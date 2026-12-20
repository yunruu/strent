import { describe, expect, it, vi } from 'vitest';
import { EXERCISE_BY_ID, getExerciseById } from '@/data';
import {
  extractJsonFromText,
  generateInitialRoutines,
  refineWorkout,
  type RoutineGenerationProfile,
  type WorkerLike,
} from '@/services/aiService';
import type {
  LLMWorkerProgress,
  LLMWorkerRequest,
  LLMWorkerResponse,
  OverloadRecommendation,
  RefineWorkoutContext,
  Routine,
} from '@/types';

type MessageListener = (event: MessageEvent<LLMWorkerResponse>) => void;
type ErrorListener = (event: ErrorEvent) => void;

class MockLLMWorker implements WorkerLike {
  public readonly postedMessages: LLMWorkerRequest[] = [];
  public terminated = false;
  private readonly messageListeners = new Set<MessageListener>();
  private readonly errorListeners = new Set<ErrorListener>();
  private readonly onPost: (req: LLMWorkerRequest, worker: MockLLMWorker) => void;

  constructor(onPost: (req: LLMWorkerRequest, worker: MockLLMWorker) => void) {
    this.onPost = onPost;
  }

  postMessage(message: LLMWorkerRequest): void {
    this.postedMessages.push(message);
    this.onPost(message, this);
  }

  terminate(): void {
    this.terminated = true;
  }

  addEventListener(type: 'message', listener: MessageListener): void;
  addEventListener(type: 'error', listener: ErrorListener): void;
  addEventListener(
    type: 'message' | 'error',
    listener: MessageListener | ErrorListener,
  ): void {
    if (type === 'message') {
      this.messageListeners.add(listener as MessageListener);
    } else {
      this.errorListeners.add(listener as ErrorListener);
    }
  }

  removeEventListener(type: 'message', listener: MessageListener): void;
  removeEventListener(type: 'error', listener: ErrorListener): void;
  removeEventListener(
    type: 'message' | 'error',
    listener: MessageListener | ErrorListener,
  ): void {
    if (type === 'message') {
      this.messageListeners.delete(listener as MessageListener);
    } else {
      this.errorListeners.delete(listener as ErrorListener);
    }
  }

  emitMessage(data: LLMWorkerResponse): void {
    const event = { data } as MessageEvent<LLMWorkerResponse>;
    for (const listener of [...this.messageListeners]) {
      listener(event);
    }
  }

  emitError(message: string): void {
    const event = { message } as ErrorEvent;
    for (const listener of [...this.errorListeners]) {
      listener(event);
    }
  }
}

const SAMPLE_PROFILE: RoutineGenerationProfile = {
  goal: 'hypertrophy',
  experience: 'intermediate',
  days_per_week: 2,
  scheduled_days: [1, 4],
  equipment: ['dumbbell', 'bodyweight'],
  injuries: '',
  unit_pref: 'kg',
};

const SAMPLE_ROUTINE: Routine = {
  id: 'routine-upper-1',
  updated_at: '2026-12-20T00:00:00.000Z',
  deleted_at: null,
  is_synced: false,
  name: 'Upper A',
  day_index: 1,
  exercises: [
    {
      exercise_id: 'barbell-bench-press',
      target_sets: 4,
      target_reps_min: 8,
      target_reps_max: 12,
      rest_seconds: 120,
    },
    {
      exercise_id: 'single-arm-dumbbell-row',
      target_sets: 3,
      target_reps_min: 8,
      target_reps_max: 12,
      rest_seconds: 90,
    },
    {
      exercise_id: 'push-up',
      target_sets: 3,
      target_reps_min: 10,
      target_reps_max: 15,
      rest_seconds: 60,
    },
  ],
};

const SAMPLE_OVERLOAD: OverloadRecommendation[] = [
  {
    exercise_id: 'single-arm-dumbbell-row',
    action: 'increase_weight',
    previous_weight: 24,
    suggested_weight: 26,
    previous_reps: 12,
    suggested_reps: 8,
    reason: 'Hit 12+ reps on all 3 sets. Add +2kg.',
  },
];

describe('extractJsonFromText', () => {
  it('parses raw JSON directly', () => {
    expect(extractJsonFromText('{"coaching_tip":"Stay tight."}')).toEqual({
      coaching_tip: 'Stay tight.',
    });
  });

  it('extracts JSON wrapped in markdown code fences with surrounding text', () => {
    const raw = [
      'Here is your adjusted workout plan:',
      '```json',
      '{ "exercises": [{ "exercise_id": "push-up" }], "coaching_tip": "Brace your core." }',
      '```',
      'Let me know if you need anything else!',
    ].join('\n');

    expect(extractJsonFromText(raw)).toEqual({
      exercises: [{ exercise_id: 'push-up' }],
      coaching_tip: 'Brace your core.',
    });
  });

  it('extracts bare JSON surrounded by stray prose even with braces inside strings', () => {
    const raw =
      'Coach note: {"coaching_tip": "Keep {tempo} controlled.", "count": 2} Done.';
    expect(extractJsonFromText(raw)).toEqual({
      coaching_tip: 'Keep {tempo} controlled.',
      count: 2,
    });
  });

  it('returns null for malformed or empty output', () => {
    expect(extractJsonFromText('')).toBeNull();
    expect(extractJsonFromText('Not JSON at all {broken')).toBeNull();
  });
});

describe('generateInitialRoutines', () => {
  it('parses valid markdown-fenced LLM output, streams progress, and terminates worker', async () => {
    const progressEvents: LLMWorkerProgress[] = [];
    let createdWorker: MockLLMWorker | null = null;

    const validJson = JSON.stringify({
      routines: [
        {
          name: 'Full Body A',
          exercises: [
            {
              exercise_id: 'dumbbell-bench-press',
              target_sets: 3,
              target_reps_min: 8,
              target_reps_max: 12,
              rest_seconds: 90,
            },
            {
              exercise_id: 'goblet-squat',
              target_sets: 3,
              target_reps_min: 10,
              target_reps_max: 12,
              rest_seconds: 90,
            },
          ],
        },
        {
          name: 'Full Body B',
          exercises: [
            {
              exercise_id: 'single-arm-dumbbell-row',
              target_sets: 3,
              target_reps_min: 8,
              target_reps_max: 12,
              rest_seconds: 90,
            },
            {
              exercise_id: 'push-up',
              target_sets: 3,
              target_reps_min: 10,
              target_reps_max: 15,
              rest_seconds: 60,
            },
          ],
        },
      ],
    });

    const result = await generateInitialRoutines(
      SAMPLE_PROFILE,
      (p) => progressEvents.push(p),
      {
        createWorker: () => {
          createdWorker = new MockLLMWorker((req, worker) => {
            if (req.command !== 'LOAD_AND_INFER') return;
            queueMicrotask(() => {
              worker.emitMessage({
                id: req.id,
                type: 'progress',
                progress: { status: 'progress', file: 'model_q4f16.onnx', progress: 50 },
              });
              worker.emitMessage({
                id: req.id,
                type: 'progress',
                progress: { status: 'inferring', message: 'Generating...' },
              });
              worker.emitMessage({
                id: req.id,
                type: 'progress',
                progress: { status: 'disposed', message: 'Disposed.' },
              });
              worker.emitMessage({
                id: req.id,
                type: 'result',
                text: `Sure!\n\`\`\`json\n${validJson}\n\`\`\``,
                backend: 'webgpu',
              });
            });
          });
          return createdWorker;
        },
      },
    );

    expect(result.source).toBe('llm');
    expect(result.backend).toBe('webgpu');
    expect(result.routines).toHaveLength(2);
    expect(result.routines[0].day_index).toBe(1);
    expect(result.routines[1].day_index).toBe(4);
    expect(result.routines[0].exercises[0].exercise_id).toBe('dumbbell-bench-press');
    expect(progressEvents.map((p) => p.status)).toEqual(['progress', 'inferring', 'disposed']);
    expect(createdWorker!.terminated).toBe(true);
  });

  it('rejects hallucinated exercise_ids and falls back to deterministic routines', async () => {
    let createdWorker: MockLLMWorker | null = null;
    const hallucinated = JSON.stringify({
      routines: [
        {
          name: 'Day 1',
          exercises: [
            { exercise_id: 'quantum-levitation-press', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
            { exercise_id: 'push-up', target_sets: 3, target_reps_min: 10, target_reps_max: 15, rest_seconds: 60 },
          ],
        },
        {
          name: 'Day 2',
          exercises: [
            { exercise_id: 'single-arm-dumbbell-row', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
            { exercise_id: 'goblet-squat', target_sets: 3, target_reps_min: 10, target_reps_max: 12, rest_seconds: 90 },
          ],
        },
      ],
    });

    const result = await generateInitialRoutines(SAMPLE_PROFILE, undefined, {
      createWorker: () => {
        createdWorker = new MockLLMWorker((req, worker) => {
          if (req.command !== 'LOAD_AND_INFER') return;
          queueMicrotask(() => {
            worker.emitMessage({ id: req.id, type: 'result', text: hallucinated, backend: 'wasm' });
          });
        });
        return createdWorker;
      },
    });

    expect(result.source).toBe('fallback');
    expect(result.routines).toHaveLength(2);
    for (const routine of result.routines) {
      for (const ex of routine.exercises) {
        expect(EXERCISE_BY_ID.has(ex.exercise_id)).toBe(true);
      }
    }
    expect(createdWorker!.terminated).toBe(true);
  });

  it('rejects exercises requiring unavailable equipment and falls back cleanly', async () => {
    const wrongEquipment = JSON.stringify({
      routines: [
        {
          name: 'Day 1',
          exercises: [
            { exercise_id: 'barbell-bench-press', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
            { exercise_id: 'push-up', target_sets: 3, target_reps_min: 10, target_reps_max: 15, rest_seconds: 60 },
          ],
        },
        {
          name: 'Day 2',
          exercises: [
            { exercise_id: 'single-arm-dumbbell-row', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
            { exercise_id: 'goblet-squat', target_sets: 3, target_reps_min: 10, target_reps_max: 12, rest_seconds: 90 },
          ],
        },
      ],
    });

    const result = await generateInitialRoutines(SAMPLE_PROFILE, undefined, {
      createWorker: () =>
        new MockLLMWorker((req, worker) => {
          if (req.command !== 'LOAD_AND_INFER') return;
          queueMicrotask(() => {
            worker.emitMessage({ id: req.id, type: 'result', text: wrongEquipment });
          });
        }),
    });

    expect(result.source).toBe('fallback');
    for (const routine of result.routines) {
      for (const ex of routine.exercises) {
        const meta = getExerciseById(ex.exercise_id);
        expect(['dumbbell', 'bodyweight']).toContain(meta?.equipment);
      }
    }
  });

  it('falls back to deterministic routines on worker error, timeout, or malformed JSON', async () => {
    // 1. Worker error response
    const errorResult = await generateInitialRoutines(SAMPLE_PROFILE, undefined, {
      createWorker: () =>
        new MockLLMWorker((req, worker) => {
          if (req.command !== 'LOAD_AND_INFER') return;
          queueMicrotask(() => {
            worker.emitMessage({ id: req.id, type: 'error', error: 'WebGPU OOM' });
          });
        }),
    });
    expect(errorResult.source).toBe('fallback');
    expect(errorResult.routines).toHaveLength(2);

    // 2. Worker timeout (must send DISPOSE and terminate)
    vi.useFakeTimers();
    let hangingWorker: MockLLMWorker | null = null;
    try {
      const timeoutPromise = generateInitialRoutines(SAMPLE_PROFILE, undefined, {
        timeoutMs: 500,
        createWorker: () => {
          hangingWorker = new MockLLMWorker(() => {
            // Never responds.
          });
          return hangingWorker;
        },
      });
      await vi.advanceTimersByTimeAsync(500);
      const timeoutResult = await timeoutPromise;

      expect(timeoutResult.source).toBe('fallback');
      expect(hangingWorker!.postedMessages.some((m) => m.command === 'DISPOSE')).toBe(true);
      expect(hangingWorker!.terminated).toBe(true);
    } finally {
      vi.useRealTimers();
    }

    // 3. Malformed JSON output
    const malformedResult = await generateInitialRoutines(SAMPLE_PROFILE, undefined, {
      createWorker: () =>
        new MockLLMWorker((req, worker) => {
          if (req.command !== 'LOAD_AND_INFER') return;
          queueMicrotask(() => {
            worker.emitMessage({ id: req.id, type: 'result', text: 'I cannot help with that.' });
          });
        }),
    });
    expect(malformedResult.source).toBe('fallback');
    expect(malformedResult.routines).toHaveLength(2);
  });

  it('serializes body weight with unit into the initial routine prompt when provided', async () => {
    let createdWorker: MockLLMWorker | null = null;
    await generateInitialRoutines(
      { ...SAMPLE_PROFILE, weight: 65, unit_pref: 'kg' },
      undefined,
      {
        createWorker: () => {
          createdWorker = new MockLLMWorker((req, worker) => {
            if (req.command !== 'LOAD_AND_INFER') return;
            queueMicrotask(() => {
              worker.emitMessage({ id: req.id, type: 'error', error: 'stop after prompt capture' });
            });
          });
          return createdWorker;
        },
      },
    );

    const inferMsg = createdWorker!.postedMessages.find((m) => m.command === 'LOAD_AND_INFER');
    expect(inferMsg?.command).toBe('LOAD_AND_INFER');
    if (inferMsg?.command === 'LOAD_AND_INFER') {
      expect(inferMsg.userPrompt).toContain('- Body weight: 65 kg');
    }

    let workerNoWeight: MockLLMWorker | null = null;
    await generateInitialRoutines(SAMPLE_PROFILE, undefined, {
      createWorker: () => {
        workerNoWeight = new MockLLMWorker((req, worker) => {
          if (req.command !== 'LOAD_AND_INFER') return;
          queueMicrotask(() => {
            worker.emitMessage({ id: req.id, type: 'error', error: 'stop after prompt capture' });
          });
        });
        return workerNoWeight;
      },
    });

    const noWeightMsg = workerNoWeight!.postedMessages.find((m) => m.command === 'LOAD_AND_INFER');
    if (noWeightMsg?.command === 'LOAD_AND_INFER') {
      expect(noWeightMsg.userPrompt).not.toContain('Body weight:');
    }
  });
});

describe('refineWorkout', () => {
  const refineContext: RefineWorkoutContext = {
    chips: ['swap_equipment', 'progressive_overload'],
    availableEquipment: ['barbell', 'dumbbell', 'bodyweight'],
    unavailableEquipment: ['barbell'],
    unitPref: 'kg',
    note: 'Bench racks are all taken.',
  };

  it('returns LLM swaps, preserves deterministic overload weights, and trims tip to 1 sentence', async () => {
    let createdWorker: MockLLMWorker | null = null;
    const llmPayload = JSON.stringify({
      exercises: [
        {
          exercise_id: 'dumbbell-bench-press',
          target_sets: 4,
          target_reps_min: 8,
          target_reps_max: 12,
          rest_seconds: 120,
          reason: 'Swapped barbell bench for dumbbell bench while racks are busy.',
        },
        {
          exercise_id: 'single-arm-dumbbell-row',
          target_sets: 3,
          target_reps_min: 8,
          target_reps_max: 12,
          rest_seconds: 90,
          reason: 'Keep dumbbell row and push 26kg.',
        },
        {
          exercise_id: 'push-up',
          target_sets: 3,
          target_reps_min: 10,
          target_reps_max: 15,
          rest_seconds: 60,
        },
      ],
      coaching_tip:
        'Control each dumbbell press with a 2-second lower. Extra second sentence should be trimmed.',
    });

    const result = await refineWorkout(
      SAMPLE_ROUTINE,
      SAMPLE_OVERLOAD,
      refineContext,
      undefined,
      {
        createWorker: () => {
          createdWorker = new MockLLMWorker((req, worker) => {
            if (req.command !== 'LOAD_AND_INFER') return;
            queueMicrotask(() => {
              worker.emitMessage({
                id: req.id,
                type: 'result',
                text: `\`\`\`json\n${llmPayload}\n\`\`\``,
                backend: 'webgpu',
              });
            });
          });
          return createdWorker;
        },
      },
    );

    expect(result.source).toBe('llm');
    expect(result.exercises[0].exercise_id).toBe('dumbbell-bench-press');
    expect(result.coaching_tip).toBe('Control each dumbbell press with a 2-second lower.');

    const swapDiff = result.diffs.find((d) => d.original_exercise_id === 'barbell-bench-press');
    expect(swapDiff?.updated_exercise_id).toBe('dumbbell-bench-press');

    const overloadDiff = result.diffs.find((d) => d.updated_exercise_id === 'single-arm-dumbbell-row');
    expect(overloadDiff?.original_weight).toBe(24);
    expect(overloadDiff?.suggested_weight).toBe(26);
    expect(createdWorker!.terminated).toBe(true);
  });

  it('rejects hallucinated exercise_ids and falls back to fallbackSwap.ts with overload preserved', async () => {
    const hallucinated = JSON.stringify({
      exercises: [
        { exercise_id: 'anti-gravity-chest-press', target_sets: 4, target_reps_min: 8, target_reps_max: 12, rest_seconds: 120 },
        { exercise_id: 'single-arm-dumbbell-row', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
        { exercise_id: 'push-up', target_sets: 3, target_reps_min: 10, target_reps_max: 15, rest_seconds: 60 },
      ],
      coaching_tip: 'Stay strong.',
    });

    const result = await refineWorkout(
      SAMPLE_ROUTINE,
      SAMPLE_OVERLOAD,
      refineContext,
      undefined,
      {
        createWorker: () =>
          new MockLLMWorker((req, worker) => {
            if (req.command !== 'LOAD_AND_INFER') return;
            queueMicrotask(() => {
              worker.emitMessage({ id: req.id, type: 'result', text: hallucinated });
            });
          }),
      },
    );

    expect(result.source).toBe('fallback');
    // Barbell bench press must be deterministically swapped away from barbell
    expect(result.exercises[0].exercise_id).not.toBe('barbell-bench-press');
    expect(getExerciseById(result.exercises[0].exercise_id)?.equipment).not.toBe('barbell');
    for (const ex of result.exercises) {
      expect(EXERCISE_BY_ID.has(ex.exercise_id)).toBe(true);
    }
    // Precomputed overload target for single-arm-dumbbell-row is preserved in fallback diffs
    const overloadDiff = result.diffs.find((d) => d.updated_exercise_id === 'single-arm-dumbbell-row');
    expect(overloadDiff?.suggested_weight).toBe(26);
  });

  it('rejects LLM output that fails to swap unavailable equipment and falls back cleanly', async () => {
    const keptBarbell = JSON.stringify({
      exercises: [
        { exercise_id: 'barbell-bench-press', target_sets: 4, target_reps_min: 8, target_reps_max: 12, rest_seconds: 120 },
        { exercise_id: 'single-arm-dumbbell-row', target_sets: 3, target_reps_min: 8, target_reps_max: 12, rest_seconds: 90 },
        { exercise_id: 'push-up', target_sets: 3, target_reps_min: 10, target_reps_max: 15, rest_seconds: 60 },
      ],
      coaching_tip: 'Just wait for the rack.',
    });

    const result = await refineWorkout(
      SAMPLE_ROUTINE,
      SAMPLE_OVERLOAD,
      refineContext,
      undefined,
      {
        createWorker: () =>
          new MockLLMWorker((req, worker) => {
            if (req.command !== 'LOAD_AND_INFER') return;
            queueMicrotask(() => {
              worker.emitMessage({ id: req.id, type: 'result', text: keptBarbell });
            });
          }),
      },
    );

    expect(result.source).toBe('fallback');
    expect(getExerciseById(result.exercises[0].exercise_id)?.equipment).not.toBe('barbell');
  });

  it('falls back seamlessly on worker crash event', async () => {
    let createdWorker: MockLLMWorker | null = null;
    const result = await refineWorkout(
      SAMPLE_ROUTINE,
      SAMPLE_OVERLOAD,
      refineContext,
      undefined,
      {
        createWorker: () => {
          createdWorker = new MockLLMWorker((req, worker) => {
            if (req.command !== 'LOAD_AND_INFER') return;
            queueMicrotask(() => {
              worker.emitError('Worker crashed unexpectedly');
            });
          });
          return createdWorker;
        },
      },
    );

    expect(result.source).toBe('fallback');
    expect(result.exercises.length).toBeGreaterThan(0);
    expect(result.coaching_tip.length).toBeGreaterThan(0);
    expect(createdWorker!.terminated).toBe(true);
  });

  it('serializes body weight with unit into the refineWorkout prompt when provided', async () => {
    let createdWorker: MockLLMWorker | null = null;
    await refineWorkout(
      SAMPLE_ROUTINE,
      SAMPLE_OVERLOAD,
      { ...refineContext, weight: 154.5, unitPref: 'lbs' },
      undefined,
      {
        createWorker: () => {
          createdWorker = new MockLLMWorker((req, worker) => {
            if (req.command !== 'LOAD_AND_INFER') return;
            queueMicrotask(() => {
              worker.emitMessage({ id: req.id, type: 'error', error: 'stop after prompt capture' });
            });
          });
          return createdWorker;
        },
      },
    );

    const inferMsg = createdWorker!.postedMessages.find((m) => m.command === 'LOAD_AND_INFER');
    expect(inferMsg?.command).toBe('LOAD_AND_INFER');
    if (inferMsg?.command === 'LOAD_AND_INFER') {
      expect(inferMsg.userPrompt).toContain('Body weight: 154.5 lbs');
    }
  });
});
