import { EXERCISE_BY_ID, getExerciseById } from '@/data';
import {
  applyDeterministicAdjustment,
  filterExercisesForEquipment,
  generateDeterministicRoutines,
} from '@/engine/fallbackSwap';
import type {
  EquipmentType,
  Exercise,
  InitialRoutinesResult,
  LLMWorkerProgress,
  LLMWorkerRequest,
  LLMWorkerResponse,
  OverloadRecommendation,
  PreWorkoutAdjustmentResult,
  RefineWorkoutContext,
  Routine,
  RoutineDiffItem,
  RoutineExercise,
  SyncCreateInput,
  UnitPreference,
  UserProfile,
} from '@/types';

export const DEFAULT_INFERENCE_TIMEOUT_MS = 90_000;
const MAX_PROMPT_CANDIDATES = 48;

export interface WorkerLike {
  postMessage(message: LLMWorkerRequest): void;
  terminate(): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<LLMWorkerResponse>) => void,
  ): void;
  addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
  removeEventListener(
    type: 'message',
    listener: (event: MessageEvent<LLMWorkerResponse>) => void,
  ): void;
  removeEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
}

export interface AIServiceOptions {
  timeoutMs?: number;
  modelId?: string;
  createWorker?: () => WorkerLike;
  signal?: AbortSignal;
}

const activeWorkers = new Set<WorkerLike>();

/**
 * Disposes and terminates any in-flight LLM Web Worker so zero model RAM
 * remains allocated when entering the Active Workout Logger.
 */
export function disposeActiveAIWorkers(): void {
  for (const worker of activeWorkers) {
    try {
      worker.postMessage({ command: 'DISPOSE', id: createRequestId() });
    } catch {
      // Ignore postMessage failures on already closing workers.
    }
    try {
      worker.terminate();
    } catch {
      // Ignore terminate failures.
    }
  }
  activeWorkers.clear();
}

export type RoutineGenerationProfile = Pick<
  UserProfile,
  'goal' | 'experience' | 'days_per_week' | 'scheduled_days' | 'equipment' | 'injuries'
> &
  Partial<Pick<UserProfile, 'gender' | 'age' | 'unit_pref' | 'weight'>>;

interface WorkerInferenceResult {
  text: string;
  backend?: 'webgpu' | 'wasm';
}

function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `llm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createDefaultWorker(): WorkerLike {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are not available in this environment.');
  }
  return new Worker(new URL('../workers/llm.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerLike;
}

async function runWorkerInference(
  params: {
    systemPrompt: string;
    userPrompt: string;
    maxNewTokens: number;
  },
  onProgress?: (progress: LLMWorkerProgress) => void,
  options?: AIServiceOptions,
): Promise<WorkerInferenceResult> {
  if (options?.signal?.aborted) {
    throw new Error('LLM inference aborted.');
  }

  const worker = options?.createWorker ? options.createWorker() : createDefaultWorker();
  activeWorkers.add(worker);
  const timeoutMs = options?.timeoutMs ?? DEFAULT_INFERENCE_TIMEOUT_MS;
  const requestId = createRequestId();

  return new Promise<WorkerInferenceResult>((resolve, reject) => {
    let settled = false;

    const cleanup = (sendDispose: boolean) => {
      clearTimeout(timer);
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      options?.signal?.removeEventListener('abort', handleAbort);
      activeWorkers.delete(worker);
      if (sendDispose) {
        try {
          worker.postMessage({ command: 'DISPOSE', id: requestId });
        } catch {
          // Worker may already be closed; proceed directly to terminate.
        }
      }
      try {
        worker.terminate();
      } catch {
        // Ignore terminate errors during teardown.
      }
    };

    const finishResolve = (value: WorkerInferenceResult) => {
      if (settled) return;
      settled = true;
      cleanup(false);
      resolve(value);
    };

    const finishReject = (reason: Error, sendDispose: boolean) => {
      if (settled) return;
      settled = true;
      cleanup(sendDispose);
      reject(reason);
    };

    const handleAbort = () => {
      finishReject(new Error('LLM inference aborted.'), true);
    };

    const handleMessage = (event: MessageEvent<LLMWorkerResponse>) => {
      const msg = event.data;
      if (!msg || msg.id !== requestId) return;

      if (msg.type === 'progress' && msg.progress) {
        onProgress?.(msg.progress);
        return;
      }

      if (msg.type === 'result') {
        finishResolve({
          text: msg.text ?? '',
          backend: msg.backend,
        });
        return;
      }

      if (msg.type === 'error') {
        finishReject(new Error(msg.error || 'LLM worker inference failed.'), false);
      }
    };

    const handleError = (event: ErrorEvent) => {
      finishReject(new Error(event.message || 'LLM worker crashed.'), false);
    };

    const timer = setTimeout(() => {
      finishReject(new Error(`LLM inference timed out after ${timeoutMs}ms.`), true);
    }, timeoutMs);

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    options?.signal?.addEventListener('abort', handleAbort, { once: true });

    try {
      worker.postMessage({
        command: 'LOAD_AND_INFER',
        id: requestId,
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        maxNewTokens: params.maxNewTokens,
        modelId: options?.modelId,
      });
    } catch (error) {
      finishReject(
        error instanceof Error ? error : new Error('Failed to post message to LLM worker.'),
        false,
      );
    }
  });
}

function findBalancedJsonSlice(text: string): string | null {
  const startCandidates: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{' || text[i] === '[') {
      startCandidates.push(i);
    }
  }

  for (const start of startCandidates) {
    const openChar = text[start];
    const closeChar = openChar === '{' ? '}' : ']';
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
        continue;
      }

      if (ch === openChar) {
        depth++;
      } else if (ch === closeChar) {
        depth--;
        if (depth === 0) {
          return text.slice(start, i + 1);
        }
      }
    }
  }

  return null;
}

/**
 * Safely extracts and parses JSON from raw LLM output, handling markdown fences
 * and leading/trailing prose. Returns null if no valid JSON can be extracted.
 */
export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    // Continue to fenced / balanced extraction.
  }

  const fencePattern = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fencePattern.exec(trimmed)) !== null) {
    const inner = match[1].trim();
    if (!inner) continue;
    try {
      return JSON.parse(inner);
    } catch {
      const nestedSlice = findBalancedJsonSlice(inner);
      if (nestedSlice) {
        try {
          return JSON.parse(nestedSlice);
        } catch {
          // Try next block.
        }
      }
    }
  }

  const slice = findBalancedJsonSlice(trimmed);
  if (slice) {
    try {
      return JSON.parse(slice);
    } catch {
      return null;
    }
  }

  return null;
}

function selectBalancedCandidates(
  candidates: readonly Exercise[],
  limit: number,
  priorityMuscles?: ReadonlySet<string>,
): Exercise[] {
  if (candidates.length <= limit) return [...candidates];

  const grouped = new Map<string, Exercise[]>();
  const ordered = priorityMuscles
    ? [...candidates].sort((a, b) => {
        const aPri = priorityMuscles.has(a.muscle_group) ? 0 : 1;
        const bPri = priorityMuscles.has(b.muscle_group) ? 0 : 1;
        return aPri - bPri;
      })
    : [...candidates];

  for (const ex of ordered) {
    const list = grouped.get(ex.muscle_group) ?? [];
    list.push(ex);
    grouped.set(ex.muscle_group, list);
  }

  const picked: Exercise[] = [];
  const queues = [...grouped.values()];
  let idx = 0;

  while (picked.length < limit) {
    let addedInPass = false;
    for (const queue of queues) {
      if (idx < queue.length) {
        picked.push(queue[idx]);
        addedInPass = true;
        if (picked.length >= limit) break;
      }
    }
    if (!addedInPass) break;
    idx++;
  }

  return picked;
}

function formatCatalogForPrompt(candidates: readonly Exercise[]): string {
  return candidates
    .map((ex) => `${ex.id}|${ex.muscle_group}|${ex.movement_pattern}|${ex.equipment}`)
    .join('\n');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePositiveInt(
  value: unknown,
  min: number,
  max: number,
  fallback?: number,
): number | null {
  if (value === undefined) {
    return fallback !== undefined ? fallback : null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeCoachingTip(tip: string): string {
  const compact = tip.replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  const sentenceMatch = compact.match(/^[^.!?]+[.!?]/);
  return sentenceMatch ? sentenceMatch[0].trim() : compact;
}

function validateGeneratedRoutines(
  parsed: unknown,
  profile: RoutineGenerationProfile,
  allowedExerciseIds: ReadonlySet<string>,
): Array<SyncCreateInput<Routine>> | null {
  if (!isPlainObject(parsed) || !Array.isArray(parsed.routines)) {
    return null;
  }

  const expectedDays = Math.max(1, Math.min(7, Math.round(profile.days_per_week)));
  if (parsed.routines.length !== expectedDays) {
    return null;
  }

  const minExercisesPerDay = allowedExerciseIds.size >= 2 ? 2 : 1;
  const validated: Array<SyncCreateInput<Routine>> = [];

  for (let dayIdx = 0; dayIdx < parsed.routines.length; dayIdx++) {
    const rawRoutine = parsed.routines[dayIdx];
    if (!isPlainObject(rawRoutine)) return null;

    const name = typeof rawRoutine.name === 'string' ? rawRoutine.name.trim() : '';
    if (!name || !Array.isArray(rawRoutine.exercises)) return null;
    if (rawRoutine.exercises.length < minExercisesPerDay || rawRoutine.exercises.length > 10) {
      return null;
    }

    const seenInDay = new Set<string>();
    const exercises: RoutineExercise[] = [];

    for (const rawEx of rawRoutine.exercises) {
      if (!isPlainObject(rawEx) || typeof rawEx.exercise_id !== 'string') {
        return null;
      }

      const exerciseId = rawEx.exercise_id.trim();
      const catalogEx = EXERCISE_BY_ID.get(exerciseId);
      if (!catalogEx || !allowedExerciseIds.has(exerciseId) || seenInDay.has(exerciseId)) {
        return null;
      }

      const targetSets = parsePositiveInt(rawEx.target_sets, 1, 10, 3);
      const targetRepsMin = parsePositiveInt(
        rawEx.target_reps_min,
        1,
        50,
        catalogEx.default_rep_range.min,
      );
      const targetRepsMax = parsePositiveInt(
        rawEx.target_reps_max,
        1,
        100,
        Math.max(catalogEx.default_rep_range.max, targetRepsMin ?? 1),
      );
      const restSeconds = parsePositiveInt(rawEx.rest_seconds, 15, 300, 90);

      if (
        targetSets === null ||
        targetRepsMin === null ||
        targetRepsMax === null ||
        restSeconds === null ||
        targetRepsMax < targetRepsMin
      ) {
        return null;
      }

      seenInDay.add(exerciseId);
      exercises.push({
        exercise_id: exerciseId,
        target_sets: targetSets,
        target_reps_min: targetRepsMin,
        target_reps_max: targetRepsMax,
        rest_seconds: restSeconds,
      });
    }

    const dayIndex =
      profile.scheduled_days[dayIdx] !== undefined ? profile.scheduled_days[dayIdx] : dayIdx;

    validated.push({
      name,
      day_index: dayIndex,
      exercises,
    });
  }

  return validated;
}

function formatBodyWeightForPrompt(
  weight?: number,
  unitPref: UnitPreference = 'kg',
): string | null {
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) {
    return null;
  }
  const normalized = Number(weight.toFixed(1));
  return `${normalized} ${unitPref}`;
}

function buildOnboardingPrompts(
  profile: RoutineGenerationProfile,
  candidates: readonly Exercise[],
): { systemPrompt: string; userPrompt: string } {
  const days = Math.max(1, Math.min(7, Math.round(profile.days_per_week)));
  const perDay =
    profile.experience === 'beginner' ? 4 : profile.experience === 'intermediate' ? 5 : 6;
  const bodyWeight = formatBodyWeightForPrompt(profile.weight, profile.unit_pref ?? 'kg');

  const systemPrompt = [
    'You are a strength coach returning STRICT JSON only. No markdown or commentary.',
    'Use ONLY exercise_id values from the provided catalog. Never invent IDs.',
    'Tailor starting intensity and bodyweight vs. assisted exercise selection to body weight and experience.',
    'Return schema: {"routines":[{"name":"string","exercises":[{"exercise_id":"id","target_sets":3,"target_reps_min":8,"target_reps_max":12,"rest_seconds":90}]}]}',
  ].join(' ');

  const userPrompt = [
    `Create ${days} workout routines (${perDay} exercises each) for:`,
    `- Goal: ${profile.goal}`,
    `- Experience: ${profile.experience}`,
    ...(bodyWeight ? [`- Body weight: ${bodyWeight}`] : []),
    `- Equipment: ${profile.equipment.join(', ') || 'bodyweight'}`,
    profile.injuries.trim() ? `- Injuries/Avoid: ${profile.injuries.trim()}` : '- Injuries: none',
    'Allowed exercises (id|muscle|pattern|equipment):',
    formatCatalogForPrompt(candidates),
  ].join('\n');

  return { systemPrompt, userPrompt };
}

/**
 * Generates initial personalized routines from onboarding profile data using
 * the local Web Worker LLM, strictly validated against exercises.json with
 * automatic fallback to deterministic split generation.
 */
export async function generateInitialRoutines(
  profile: RoutineGenerationProfile,
  onProgress?: (progress: LLMWorkerProgress) => void,
  options?: AIServiceOptions,
): Promise<InitialRoutinesResult> {
  const filteredCandidates = filterExercisesForEquipment(profile.equipment, {
    injuries: profile.injuries,
  });
  const allowedIds = new Set(filteredCandidates.map((ex) => ex.id));
  const promptCandidates = selectBalancedCandidates(filteredCandidates, MAX_PROMPT_CANDIDATES);
  const { systemPrompt, userPrompt } = buildOnboardingPrompts(profile, promptCandidates);

  try {
    const inference = await runWorkerInference(
      {
        systemPrompt,
        userPrompt,
        maxNewTokens: 768,
      },
      onProgress,
      options,
    );

    const parsed = extractJsonFromText(inference.text);
    const validated = validateGeneratedRoutines(parsed, profile, allowedIds);

    if (validated) {
      return {
        routines: validated,
        source: 'llm',
        backend: inference.backend,
      };
    }
  } catch {
    // Transparent fallback below on worker failure, timeout, OOM, or parse error.
  }

  return {
    routines: generateDeterministicRoutines(profile),
    source: 'fallback',
  };
}

function buildRefinePrompts(
  routine: Routine,
  overloadSuggestions: readonly OverloadRecommendation[],
  userContext: RefineWorkoutContext,
  candidates: readonly Exercise[],
): { systemPrompt: string; userPrompt: string } {
  const unitPref = userContext.unitPref ?? 'kg';
  const bodyWeight = formatBodyWeightForPrompt(userContext.weight, unitPref);
  const systemPrompt = [
    'You are a strength coach returning STRICT JSON only. No markdown or commentary.',
    'Use ONLY exercise_id values from the current routine or allowed catalog. Never invent IDs.',
    'Keep deterministic overload weight/rep targets intact; never invent weight math.',
    'Consider body weight when tailoring bodyweight exercise choices and coaching tips.',
    'Return schema: {"exercises":[{"exercise_id":"id","target_sets":3,"target_reps_min":8,"target_reps_max":12,"rest_seconds":90,"reason":"short reason"}],"coaching_tip":"one concise sentence"}',
  ].join(' ');

  const currentLines = routine.exercises.map((ex) => {
    const meta = getExerciseById(ex.exercise_id);
    return `${ex.exercise_id}|${meta?.muscle_group ?? 'unknown'}|${meta?.equipment ?? 'unknown'}|${ex.target_sets}x${ex.target_reps_min}-${ex.target_reps_max}|rest:${ex.rest_seconds}s`;
  });

  const overloadLines =
    overloadSuggestions.length > 0
      ? overloadSuggestions.map(
          (rec) =>
            `${rec.exercise_id}: ${rec.action} ${rec.previous_weight}${unitPref}->${rec.suggested_weight}${unitPref}, reps ${rec.suggested_reps} (${rec.reason})`,
        )
      : ['none'];

  const userPrompt = [
    `Routine: ${routine.name}`,
    ...(bodyWeight ? [`Body weight: ${bodyWeight}`] : []),
    `Active chips: ${userContext.chips.join(', ') || 'none'}`,
    `Unavailable equipment: ${userContext.unavailableEquipment?.join(', ') || 'none'}`,
    `Exercises to swap (busy/unavailable): ${userContext.swapExerciseIds?.join(', ') || 'none'}`,
    userContext.injuries?.trim() ? `Injuries: ${userContext.injuries.trim()}` : 'Injuries: none',
    userContext.note?.trim() ? `User note: ${userContext.note.trim()}` : 'User note: none',
    'Current exercises (id|muscle|equipment|setsxreps|rest):',
    ...currentLines,
    'Deterministic overload recommendations:',
    ...overloadLines,
    'Allowed swap candidates (id|muscle|pattern|equipment):',
    formatCatalogForPrompt(candidates),
  ].join('\n');

  return { systemPrompt, userPrompt };
}

function validateRefinedWorkout(
  parsed: unknown,
  routine: Routine,
  overloadSuggestions: readonly OverloadRecommendation[],
  allowedSwapIds: ReadonlySet<string>,
  unavailableEquipment: ReadonlySet<EquipmentType>,
  swapExerciseIds: ReadonlySet<string>,
): PreWorkoutAdjustmentResult | null {
  if (!isPlainObject(parsed) || !Array.isArray(parsed.exercises)) {
    return null;
  }

  const rawTip = typeof parsed.coaching_tip === 'string' ? sanitizeCoachingTip(parsed.coaching_tip) : '';
  if (!rawTip) {
    return null;
  }

  if (parsed.exercises.length === 0 || parsed.exercises.length > routine.exercises.length) {
    return null;
  }

  const originalById = new Map(routine.exercises.map((ex) => [ex.exercise_id, ex]));
  const overloadById = new Map(overloadSuggestions.map((rec) => [rec.exercise_id, rec]));
  const seenIds = new Set<string>();
  const exercises: RoutineExercise[] = [];
  const diffs: RoutineDiffItem[] = [];

  for (let idx = 0; idx < parsed.exercises.length; idx++) {
    const rawEx = parsed.exercises[idx];
    if (!isPlainObject(rawEx) || typeof rawEx.exercise_id !== 'string') {
      return null;
    }

    const exerciseId = rawEx.exercise_id.trim();
    const catalogEx = EXERCISE_BY_ID.get(exerciseId);
    if (!catalogEx || seenIds.has(exerciseId)) {
      return null;
    }

    // Reject if the model returned an exercise requiring unavailable equipment
    // or failed to replace an explicitly requested swap exercise.
    if (unavailableEquipment.has(catalogEx.equipment) || swapExerciseIds.has(exerciseId)) {
      return null;
    }

    // Swapped exercises must come from the equipment/injury-filtered catalog.
    const isOriginalExercise = originalById.has(exerciseId);
    if (!isOriginalExercise && !allowedSwapIds.has(exerciseId)) {
      return null;
    }

    const baseline = originalById.get(exerciseId) ?? routine.exercises[idx];
    if (!baseline) return null;

    const targetSets = parsePositiveInt(rawEx.target_sets, 1, 10, baseline.target_sets);
    const targetRepsMin = parsePositiveInt(
      rawEx.target_reps_min,
      1,
      50,
      baseline.target_reps_min,
    );
    const targetRepsMax = parsePositiveInt(
      rawEx.target_reps_max,
      1,
      100,
      Math.max(baseline.target_reps_max, targetRepsMin ?? 1),
    );
    const restSeconds = parsePositiveInt(rawEx.rest_seconds, 15, 300, baseline.rest_seconds);

    if (
      targetSets === null ||
      targetRepsMin === null ||
      targetRepsMax === null ||
      restSeconds === null ||
      targetRepsMax < targetRepsMin
    ) {
      return null;
    }

    seenIds.add(exerciseId);

    const overload = overloadById.get(exerciseId);
    const finalRepsMin =
      overload && overload.action === 'increase_reps'
        ? Math.max(targetRepsMin, overload.suggested_reps)
        : targetRepsMin;
    const finalRepsMax = Math.max(targetRepsMax, finalRepsMin);

    const updated: RoutineExercise = {
      exercise_id: exerciseId,
      target_sets: targetSets,
      target_reps_min: finalRepsMin,
      target_reps_max: finalRepsMax,
      rest_seconds: restSeconds,
    };

    exercises.push(updated);

    const rawReason = typeof rawEx.reason === 'string' ? rawEx.reason.trim() : '';
    const reasons: string[] = [];
    if (rawReason) reasons.push(rawReason);
    if (overload && !rawReason.includes(overload.reason)) {
      reasons.push(overload.reason);
    }

    const changed =
      updated.exercise_id !== baseline.exercise_id ||
      updated.target_sets !== baseline.target_sets ||
      updated.target_reps_min !== baseline.target_reps_min ||
      updated.target_reps_max !== baseline.target_reps_max ||
      (overload !== undefined && overload.suggested_weight !== overload.previous_weight);

    if (changed) {
      diffs.push({
        original_exercise_id: baseline.exercise_id,
        updated_exercise_id: updated.exercise_id,
        original_weight: overload?.previous_weight,
        suggested_weight: overload?.suggested_weight,
        original_sets: baseline.target_sets,
        suggested_sets: updated.target_sets,
        original_reps_min: baseline.target_reps_min,
        original_reps_max: baseline.target_reps_max,
        suggested_reps_min: updated.target_reps_min,
        suggested_reps_max: updated.target_reps_max,
        reason: reasons.join(' ') || 'Adjusted for today’s session.',
      });
    }
  }

  return {
    exercises,
    diffs,
    coaching_tip: rawTip,
    source: 'llm',
  };
}

function buildFallbackRefinement(
  routine: Routine,
  overloadSuggestions: readonly OverloadRecommendation[],
  userContext: RefineWorkoutContext,
): PreWorkoutAdjustmentResult {
  const baseResult = applyDeterministicAdjustment(
    {
      routine,
      chips: userContext.chips,
      unavailable_equipment: userContext.unavailableEquipment,
      swap_exercise_ids: userContext.swapExerciseIds,
      note: userContext.note,
    },
    {
      profile: {
        equipment: userContext.availableEquipment,
        injuries: userContext.injuries ?? '',
        unit_pref: userContext.unitPref ?? 'kg',
        weight: userContext.weight,
      },
      recentLogsByExercise: userContext.recentLogsByExercise,
    },
  );

  // If caller already supplied precomputed overload suggestions without raw logs,
  // merge them cleanly into the fallback result so deterministic targets are never lost.
  if (overloadSuggestions.length === 0 || userContext.recentLogsByExercise) {
    return baseResult;
  }

  const overloadById = new Map(overloadSuggestions.map((rec) => [rec.exercise_id, rec]));
  const diffByUpdatedId = new Map(baseResult.diffs.map((d) => [d.updated_exercise_id, d]));
  const originalById = new Map(routine.exercises.map((e) => [e.exercise_id, e]));

  const mergedExercises = baseResult.exercises.map((ex) => {
    const rec = overloadById.get(ex.exercise_id);
    if (!rec) return ex;

    const updatedEx =
      rec.action === 'increase_reps'
        ? {
            ...ex,
            target_reps_min: Math.max(ex.target_reps_min, rec.suggested_reps),
            target_reps_max: Math.max(ex.target_reps_max, rec.suggested_reps),
          }
        : ex;

    const existingDiff = diffByUpdatedId.get(ex.exercise_id);
    if (existingDiff) {
      existingDiff.original_weight = rec.previous_weight;
      existingDiff.suggested_weight = rec.suggested_weight;
      existingDiff.suggested_reps_min = updatedEx.target_reps_min;
      existingDiff.suggested_reps_max = updatedEx.target_reps_max;
      if (!existingDiff.reason.includes(rec.reason)) {
        existingDiff.reason = `${existingDiff.reason} ${rec.reason}`.trim();
      }
    } else if (
      rec.suggested_weight !== rec.previous_weight ||
      updatedEx.target_reps_min !== ex.target_reps_min
    ) {
      const orig = originalById.get(ex.exercise_id) ?? ex;
      baseResult.diffs.push({
        original_exercise_id: orig.exercise_id,
        updated_exercise_id: updatedEx.exercise_id,
        original_weight: rec.previous_weight,
        suggested_weight: rec.suggested_weight,
        original_sets: orig.target_sets,
        suggested_sets: updatedEx.target_sets,
        original_reps_min: orig.target_reps_min,
        original_reps_max: orig.target_reps_max,
        suggested_reps_min: updatedEx.target_reps_min,
        suggested_reps_max: updatedEx.target_reps_max,
        reason: rec.reason,
      });
    }

    return updatedEx;
  });

  return {
    ...baseResult,
    exercises: mergedExercises,
    source: 'fallback',
  };
}

/**
 * Refines a scheduled workout using deterministic progressive overload math +
 * pre-workout user context (unavailable gear, low energy, custom note) via the
 * local LLM worker, with strict catalog validation and automatic fallback.
 */
export async function refineWorkout(
  routine: Routine,
  overloadSuggestions: readonly OverloadRecommendation[],
  userContext: RefineWorkoutContext,
  onProgress?: (progress: LLMWorkerProgress) => void,
  options?: AIServiceOptions,
): Promise<PreWorkoutAdjustmentResult> {
  const unavailableSet = new Set<EquipmentType>(userContext.unavailableEquipment ?? []);
  const swapExerciseSet = new Set<string>(userContext.swapExerciseIds ?? []);
  const filteredCandidates = filterExercisesForEquipment(userContext.availableEquipment, {
    unavailableEquipment: userContext.unavailableEquipment,
    injuries: userContext.injuries,
  });
  const allowedSwapIds = new Set(filteredCandidates.map((ex) => ex.id));

  const routineMuscles = new Set<string>();
  for (const ex of routine.exercises) {
    const meta = getExerciseById(ex.exercise_id);
    if (meta) routineMuscles.add(meta.muscle_group);
  }

  const promptCandidates = selectBalancedCandidates(
    filteredCandidates,
    40,
    routineMuscles,
  );
  const { systemPrompt, userPrompt } = buildRefinePrompts(
    routine,
    overloadSuggestions,
    userContext,
    promptCandidates,
  );

  try {
    const inference = await runWorkerInference(
      {
        systemPrompt,
        userPrompt,
        maxNewTokens: 512,
      },
      onProgress,
      options,
    );

    const parsed = extractJsonFromText(inference.text);
    const validated = validateRefinedWorkout(
      parsed,
      routine,
      overloadSuggestions,
      allowedSwapIds,
      unavailableSet,
      swapExerciseSet,
    );

    if (validated) {
      return validated;
    }
  } catch {
    // Transparent fallback below on worker failure, timeout, OOM, or hallucination.
  }

  return buildFallbackRefinement(routine, overloadSuggestions, userContext);
}
