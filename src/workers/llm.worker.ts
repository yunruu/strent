import {
  env,
  pipeline,
  type ProgressInfo,
  type TextGenerationOutput,
  type TextGenerationPipeline,
} from '@huggingface/transformers';
import type {
  LLMWorkerInferRequest,
  LLMWorkerProgress,
  LLMWorkerRequest,
  LLMWorkerResponse,
} from '@/types';

export const DEFAULT_MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct';

// Always fetch quantized weights from Hugging Face Hub and cache in browser Cache Storage.
env.allowLocalModels = false;

interface GPUAdapterLike {
  features?: { has(feature: string): boolean };
}

interface NavigatorWithGPU {
  gpu?: {
    requestAdapter(): Promise<GPUAdapterLike | null>;
  };
}

type ComputeBackend = 'webgpu' | 'wasm';
type QuantDtype = 'q4f16' | 'q4';

let activePipeline: TextGenerationPipeline | null = null;

function postWorkerMessage(message: LLMWorkerResponse): void {
  self.postMessage(message);
}

function mapProgressInfo(info: ProgressInfo): LLMWorkerProgress {
  switch (info.status) {
    case 'initiate':
      return {
        status: 'initiate',
        file: info.file,
        message: `Initializing ${info.file}`,
      };
    case 'download':
      return {
        status: 'download',
        file: info.file,
        message: `Downloading ${info.file}`,
      };
    case 'progress':
      return {
        status: 'progress',
        file: info.file,
        progress: info.progress,
        loaded: info.loaded,
        total: info.total,
        message: `Loading ${info.file} (${Math.round(info.progress)}%)`,
      };
    case 'done':
      return {
        status: 'done',
        file: info.file,
        progress: 100,
        message: `Loaded ${info.file}`,
      };
    case 'ready':
      return {
        status: 'ready',
        progress: 100,
        message: `Model ready (${info.model})`,
      };
  }
}

async function detectPreferredBackend(): Promise<{
  device: ComputeBackend;
  dtype: QuantDtype;
}> {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorWithGPU) : undefined;
  if (!nav?.gpu) {
    return { device: 'wasm', dtype: 'q4' };
  }

  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) {
      return { device: 'wasm', dtype: 'q4' };
    }
    const supportsF16 = adapter.features?.has('shader-f16') ?? false;
    return {
      device: 'webgpu',
      dtype: supportsF16 ? 'q4f16' : 'q4',
    };
  } catch {
    return { device: 'wasm', dtype: 'q4' };
  }
}

async function createGenerationPipeline(
  modelId: string,
  device: ComputeBackend,
  dtype: QuantDtype,
  onProgress: (progress: LLMWorkerProgress) => void,
): Promise<TextGenerationPipeline> {
  const pipe = await pipeline('text-generation', modelId, {
    device,
    dtype,
    progress_callback: (info: ProgressInfo) => {
      onProgress(mapProgressInfo(info));
    },
  });
  return pipe as TextGenerationPipeline;
}

async function loadPipelineWithFallback(
  modelId: string,
  onProgress: (progress: LLMWorkerProgress) => void,
): Promise<{ pipe: TextGenerationPipeline; backend: ComputeBackend }> {
  const preferred = await detectPreferredBackend();

  try {
    const pipe = await createGenerationPipeline(
      modelId,
      preferred.device,
      preferred.dtype,
      onProgress,
    );
    return { pipe, backend: preferred.device };
  } catch (webgpuError) {
    if (preferred.device !== 'webgpu') {
      throw webgpuError;
    }

    onProgress({
      status: 'initiate',
      message: 'WebGPU unavailable or failed; falling back to WASM backend.',
    });

    const pipe = await createGenerationPipeline(modelId, 'wasm', 'q4', onProgress);
    return { pipe, backend: 'wasm' };
  }
}

function extractGeneratedText(output: TextGenerationOutput | TextGenerationOutput[]): string {
  const firstEntry = Array.isArray(output) ? output[0] : output;
  const single = Array.isArray(firstEntry) ? firstEntry[0] : firstEntry;
  if (!single) return '';

  const generated = single.generated_text;
  if (typeof generated === 'string') {
    return generated.trim();
  }

  if (Array.isArray(generated)) {
    const lastMessage = generated[generated.length - 1];
    if (lastMessage && typeof lastMessage.content === 'string') {
      return lastMessage.content.trim();
    }
  }

  return '';
}

async function disposePipeline(
  pipe: TextGenerationPipeline | null,
  onProgress?: (progress: LLMWorkerProgress) => void,
): Promise<void> {
  const target = pipe ?? activePipeline;
  activePipeline = null;

  if (target) {
    try {
      await target.dispose();
    } catch {
      // Best-effort cleanup so worker never hangs during disposal.
    }
  }

  onProgress?.({
    status: 'disposed',
    message: 'Model weights disposed from memory.',
  });
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

async function handleLoadAndInfer(request: LLMWorkerInferRequest): Promise<void> {
  const emitProgress = (progress: LLMWorkerProgress) => {
    postWorkerMessage({
      id: request.id,
      type: 'progress',
      progress,
    });
  };

  // Enforce strict Load -> Infer -> Dispose: clear any stale pipeline before loading.
  if (activePipeline) {
    await disposePipeline(activePipeline);
  }

  const modelId = request.modelId ?? DEFAULT_MODEL_ID;
  let pipe: TextGenerationPipeline | null = null;
  let backend: ComputeBackend = 'wasm';
  let resultText = '';

  try {
    const loaded = await loadPipelineWithFallback(modelId, emitProgress);
    pipe = loaded.pipe;
    backend = loaded.backend;
    activePipeline = pipe;

    emitProgress({
      status: 'inferring',
      message: `Generating plan on ${backend.toUpperCase()}...`,
    });

    const messages = [
      { role: 'system', content: request.systemPrompt },
      { role: 'user', content: request.userPrompt },
    ];

    const output = await pipe(messages, {
      max_new_tokens: request.maxNewTokens ?? 512,
      do_sample: false,
      return_full_text: false,
    });

    resultText = extractGeneratedText(output);
  } catch (error) {
    await disposePipeline(pipe, emitProgress);
    postWorkerMessage({
      id: request.id,
      type: 'error',
      error: formatError(error),
    });
    return;
  }

  // Always dispose before posting final result so GPU/WASM buffers are released before termination.
  await disposePipeline(pipe, emitProgress);
  postWorkerMessage({
    id: request.id,
    type: 'result',
    text: resultText,
    backend,
  });
}

async function handleDispose(id: string): Promise<void> {
  await disposePipeline(activePipeline, (progress) => {
    postWorkerMessage({
      id,
      type: 'progress',
      progress,
    });
  });

  postWorkerMessage({
    id,
    type: 'disposed',
  });
}

self.addEventListener('message', (event: MessageEvent<LLMWorkerRequest>) => {
  const request = event.data;
  if (!request) return;

  if (request.command === 'LOAD_AND_INFER') {
    void handleLoadAndInfer(request);
  } else if (request.command === 'DISPOSE') {
    void handleDispose(request.id);
  }
});
