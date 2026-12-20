import type {
  ExerciseLog,
  Routine,
  RoutineDiffItem,
  RoutineExercise,
  UnitPreference,
} from '@/types';

export interface ActiveWorkoutLaunchConfig {
  routine: Routine;
  exercises: RoutineExercise[];
  suggestedWeights?: Record<string, number>;
  coachingTip?: string;
  sessionNote?: string;
}

export interface WorkoutSetDraft {
  id: string;
  set_number: number;
  weight: string;
  reps: string;
  rpe: string;
  is_completed: boolean;
  is_pr: boolean;
  previousLabel: string | null;
}

export interface ExerciseHistoryBaseline {
  previousSets: ExerciseLog[];
  maxWeight: number;
  maxEstimated1RM: number;
  maxBodyweightReps: number;
  hasHistory: boolean;
}

export interface ActiveExerciseDraft {
  uid: string;
  exercise_id: string;
  target_reps_min: number;
  target_reps_max: number;
  rest_seconds: number;
  sets: WorkoutSetDraft[];
}

export interface ExercisePersonalRecord {
  exercise_id: string;
  bestWeight: number;
  bestWeightReps: number;
  bestEstimated1RM: number;
  bestEstimated1RMWeight: number;
  bestEstimated1RMReps: number;
  achievedAt: string;
  sessionId: string;
}

let draftCounter = 0;

function createDraftId(prefix: string): string {
  draftCounter += 1;
  return `${prefix}-${Date.now()}-${draftCounter}`;
}

export function estimateOneRepMax(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function parseNumericInput(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

export function parseOptionalRpe(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.min(10, Math.round(parsed * 10) / 10);
}

export function formatWeightNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatPreviousSetLabel(
  log: Pick<ExerciseLog, 'weight' | 'reps'>,
  unitPref: UnitPreference,
): string {
  if (log.weight <= 0) {
    return `BW × ${log.reps}`;
  }
  return `${formatWeightNumber(log.weight)}${unitPref} × ${log.reps}`;
}

export function buildHistoryBaseline(
  historicalLogs: readonly ExerciseLog[],
): ExerciseHistoryBaseline {
  const completed = historicalLogs.filter(
    (log) => log.deleted_at === null && log.is_completed,
  );

  if (completed.length === 0) {
    return {
      previousSets: [],
      maxWeight: 0,
      maxEstimated1RM: 0,
      maxBodyweightReps: 0,
      hasHistory: false,
    };
  }

  const latestSessionId = completed[0].session_id;
  const previousSets = completed
    .filter((log) => log.session_id === latestSessionId)
    .sort((a, b) => a.set_number - b.set_number);

  let maxWeight = 0;
  let maxEstimated1RM = 0;
  let maxBodyweightReps = 0;

  for (const log of completed) {
    if (log.weight > maxWeight) {
      maxWeight = log.weight;
    }
    const e1rm = estimateOneRepMax(log.weight, log.reps);
    if (e1rm > maxEstimated1RM) {
      maxEstimated1RM = e1rm;
    }
    if (log.weight <= 0 && log.reps > maxBodyweightReps) {
      maxBodyweightReps = log.reps;
    }
  }

  return {
    previousSets,
    maxWeight,
    maxEstimated1RM,
    maxBodyweightReps,
    hasHistory: true,
  };
}

export function recomputeExercisePrFlags(
  sets: readonly WorkoutSetDraft[],
  baseline: ExerciseHistoryBaseline,
): WorkoutSetDraft[] {
  let runningMaxWeight = baseline.maxWeight;
  let runningMax1RM = baseline.maxEstimated1RM;
  let runningMaxBwReps = baseline.maxBodyweightReps;

  return sets.map((set) => {
    if (!set.is_completed) {
      return set.is_pr ? { ...set, is_pr: false } : set;
    }

    const weight = parseNumericInput(set.weight);
    const reps = Math.floor(parseNumericInput(set.reps));

    if (reps <= 0) {
      return set.is_pr ? { ...set, is_pr: false } : set;
    }

    let isPr = false;

    if (weight > 0) {
      const e1rm = estimateOneRepMax(weight, reps);
      if (weight > runningMaxWeight || e1rm > runningMax1RM) {
        isPr = true;
      }
      if (weight > runningMaxWeight) runningMaxWeight = weight;
      if (e1rm > runningMax1RM) runningMax1RM = e1rm;
    } else if (runningMaxWeight === 0 && reps > runningMaxBwReps) {
      isPr = true;
      runningMaxBwReps = reps;
    }

    return set.is_pr === isPr ? set : { ...set, is_pr: isPr };
  });
}

export function createNextSetDraft(
  setNumber: number,
  previousSet: ExerciseLog | undefined,
  lastDraftSet: WorkoutSetDraft | undefined,
  targetRepsMin: number,
  unitPref: UnitPreference,
  suggestedWeight?: number,
): WorkoutSetDraft {
  const defaultWeight =
    suggestedWeight !== undefined && suggestedWeight > 0
      ? formatWeightNumber(suggestedWeight)
      : lastDraftSet?.weight ??
        (previousSet && previousSet.weight > 0 ? formatWeightNumber(previousSet.weight) : '');

  const defaultReps =
    lastDraftSet?.reps ??
    (previousSet && previousSet.reps > 0 ? String(previousSet.reps) : String(targetRepsMin));

  return {
    id: createDraftId('set'),
    set_number: setNumber,
    weight: defaultWeight,
    reps: defaultReps,
    rpe: '',
    is_completed: false,
    is_pr: false,
    previousLabel: previousSet ? formatPreviousSetLabel(previousSet, unitPref) : null,
  };
}

export function buildInitialExerciseDraft(
  item: RoutineExercise,
  baseline: ExerciseHistoryBaseline,
  unitPref: UnitPreference,
  suggestedWeight?: number,
): ActiveExerciseDraft {
  const count = Math.max(1, item.target_sets);
  const sets: WorkoutSetDraft[] = [];

  for (let i = 0; i < count; i++) {
    const setNumber = i + 1;
    const prevMatch =
      baseline.previousSets.find((log) => log.set_number === setNumber) ??
      baseline.previousSets[baseline.previousSets.length - 1];

    const defaultWeight =
      suggestedWeight !== undefined && suggestedWeight > 0
        ? formatWeightNumber(suggestedWeight)
        : prevMatch && prevMatch.weight > 0
          ? formatWeightNumber(prevMatch.weight)
          : '';

    const defaultReps =
      prevMatch && prevMatch.reps > 0 ? String(prevMatch.reps) : String(item.target_reps_min);

    sets.push({
      id: createDraftId('set'),
      set_number: setNumber,
      weight: defaultWeight,
      reps: defaultReps,
      rpe: '',
      is_completed: false,
      is_pr: false,
      previousLabel: prevMatch ? formatPreviousSetLabel(prevMatch, unitPref) : null,
    });
  }

  return {
    uid: createDraftId('ex'),
    exercise_id: item.exercise_id,
    target_reps_min: item.target_reps_min,
    target_reps_max: item.target_reps_max,
    rest_seconds: item.rest_seconds,
    sets,
  };
}

export function calculateDraftTotalVolume(exercises: readonly ActiveExerciseDraft[]): number {
  let total = 0;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      if (!set.is_completed) continue;
      const weight = parseNumericInput(set.weight);
      const reps = Math.floor(parseNumericInput(set.reps));
      if (weight > 0 && reps > 0) {
        total += weight * reps;
      }
    }
  }
  return Math.round(total * 10) / 10;
}

export function countDraftCompletedSets(exercises: readonly ActiveExerciseDraft[]): number {
  let count = 0;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      if (set.is_completed) count += 1;
    }
  }
  return count;
}

export function countDraftPrs(exercises: readonly ActiveExerciseDraft[]): number {
  let count = 0;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      if (set.is_completed && set.is_pr) count += 1;
    }
  }
  return count;
}

export function extractSuggestedWeightsFromDiffs(
  diffs: readonly RoutineDiffItem[],
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const diff of diffs) {
    if (diff.suggested_weight !== undefined && Number.isFinite(diff.suggested_weight)) {
      map[diff.updated_exercise_id] = diff.suggested_weight;
    }
  }
  return map;
}

export function formatElapsedTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatDurationShort(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function formatVolume(
  volume: number,
  unitPref: UnitPreference,
  compact = false,
): string {
  const safe = Math.max(0, Math.round(volume));
  if (compact && safe >= 10_000) {
    return `${(safe / 1000).toFixed(1)}k ${unitPref}`;
  }
  return `${safe.toLocaleString()} ${unitPref}`;
}

export function derivePersonalRecords(
  allCompletedLogs: readonly ExerciseLog[],
  sessionDateById: ReadonlyMap<string, string>,
): ExercisePersonalRecord[] {
  const map = new Map<string, ExercisePersonalRecord>();

  for (const log of allCompletedLogs) {
    if (log.deleted_at !== null || !log.is_completed || log.reps <= 0) continue;

    const e1rm = estimateOneRepMax(log.weight, log.reps);
    const achievedAt = sessionDateById.get(log.session_id) ?? log.updated_at;
    const existing = map.get(log.exercise_id);

    if (!existing) {
      map.set(log.exercise_id, {
        exercise_id: log.exercise_id,
        bestWeight: log.weight,
        bestWeightReps: log.reps,
        bestEstimated1RM: e1rm,
        bestEstimated1RMWeight: log.weight,
        bestEstimated1RMReps: log.reps,
        achievedAt,
        sessionId: log.session_id,
      });
      continue;
    }

    const beatsWeight =
      log.weight > existing.bestWeight ||
      (log.weight === existing.bestWeight && log.reps > existing.bestWeightReps);
    const beats1RM = e1rm > existing.bestEstimated1RM;

    if (beatsWeight) {
      existing.bestWeight = log.weight;
      existing.bestWeightReps = log.reps;
      existing.achievedAt = achievedAt;
      existing.sessionId = log.session_id;
    }
    if (beats1RM) {
      existing.bestEstimated1RM = e1rm;
      existing.bestEstimated1RMWeight = log.weight;
      existing.bestEstimated1RMReps = log.reps;
    }
  }

  return [...map.values()].sort((a, b) => {
    const dateDiff = b.achievedAt.localeCompare(a.achievedAt);
    if (dateDiff !== 0) return dateDiff;
    return b.bestEstimated1RM - a.bestEstimated1RM;
  });
}

export function groupLogsByExerciseOrder(
  logs: readonly ExerciseLog[],
): Array<{ exercise_id: string; sets: ExerciseLog[] }> {
  const order: string[] = [];
  const grouped = new Map<string, ExerciseLog[]>();

  for (const log of logs) {
    if (log.deleted_at !== null) continue;
    if (!grouped.has(log.exercise_id)) {
      order.push(log.exercise_id);
      grouped.set(log.exercise_id, []);
    }
    grouped.get(log.exercise_id)!.push(log);
  }

  return order.map((exerciseId) => ({
    exercise_id: exerciseId,
    sets: grouped.get(exerciseId)!.sort((a, b) => a.set_number - b.set_number),
  }));
}
