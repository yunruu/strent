import { getExerciseById } from '@/data';
import type {
  EquipmentType,
  ExerciseLog,
  OverloadRecommendation,
  Routine,
  RoutineExercise,
  UnitPreference,
} from '@/types';

const KG_INCREMENT_BY_EQUIPMENT: Record<EquipmentType, number> = {
  barbell: 2.5,
  machine: 2.5,
  cable: 2.5,
  dumbbell: 2,
  kettlebell: 2,
  bodyweight: 0,
  bands: 0,
  pull_up_bar: 0,
  bench: 0,
};

const LBS_INCREMENT_BY_EQUIPMENT: Record<EquipmentType, number> = {
  barbell: 5,
  machine: 5,
  cable: 5,
  dumbbell: 5,
  kettlebell: 5,
  bodyweight: 0,
  bands: 0,
  pull_up_bar: 0,
  bench: 0,
};

export interface OverloadInput {
  exercise: RoutineExercise;
  /** Completed logs for this exercise, ordered newest session first */
  recentLogs: ExerciseLog[];
  equipment?: EquipmentType;
  unitPref: UnitPreference;
}

export function getWeightIncrement(
  equipment: EquipmentType,
  unitPref: UnitPreference,
): number {
  return unitPref === 'kg'
    ? KG_INCREMENT_BY_EQUIPMENT[equipment]
    : LBS_INCREMENT_BY_EQUIPMENT[equipment];
}

export function roundToStep(value: number, step: number): number {
  if (step <= 0) return Math.max(0, Math.round(value * 10) / 10);
  return Math.max(0, Math.round(value / step) * step);
}

function groupBySession(logs: ExerciseLog[]): ExerciseLog[][] {
  const sessionOrder: string[] = [];
  const grouped = new Map<string, ExerciseLog[]>();

  for (const log of logs) {
    if (log.deleted_at !== null || !log.is_completed) continue;
    if (!grouped.has(log.session_id)) {
      sessionOrder.push(log.session_id);
      grouped.set(log.session_id, []);
    }
    grouped.get(log.session_id)!.push(log);
  }

  return sessionOrder
    .slice(0, 3)
    .map((sessionId) =>
      grouped.get(sessionId)!.sort((a, b) => a.set_number - b.set_number),
    );
}

function averageRpe(sets: ExerciseLog[]): number | null {
  const rpes = sets
    .map((s) => s.rpe)
    .filter((rpe): rpe is number => rpe !== null && Number.isFinite(rpe));
  if (rpes.length === 0) return null;
  return rpes.reduce((sum, r) => sum + r, 0) / rpes.length;
}

export function calculateOverloadRecommendation(
  input: OverloadInput,
): OverloadRecommendation | null {
  const sessions = groupBySession(input.recentLogs);
  if (sessions.length === 0) return null;

  const { exercise, unitPref } = input;
  const catalogExercise = getExerciseById(exercise.exercise_id);
  const equipment: EquipmentType =
    input.equipment ?? catalogExercise?.equipment ?? 'barbell';
  const increment = getWeightIncrement(equipment, unitPref);

  const latestSets = sessions[0];
  const workingWeight = Math.max(...latestSets.map((s) => s.weight));
  const minReps = Math.min(...latestSets.map((s) => s.reps));
  const avgRpe = averageRpe(latestSets);

  const hitAllSetsAtCeiling =
    latestSets.length >= exercise.target_sets &&
    latestSets.every((s) => s.reps >= exercise.target_reps_max);

  // 1. Hit ceiling on every target set -> step up weight (or reps if bodyweight/unweighted)
  if (hitAllSetsAtCeiling) {
    if (increment > 0) {
      const nextWeight = roundToStep(workingWeight + increment, increment);
      return {
        exercise_id: exercise.exercise_id,
        action: 'increase_weight',
        previous_weight: workingWeight,
        suggested_weight: nextWeight,
        previous_reps: minReps,
        suggested_reps: exercise.target_reps_min,
        reason: `Hit ${exercise.target_reps_max}+ reps on all ${exercise.target_sets} sets. Add +${increment}${unitPref}.`,
      };
    }

    return {
      exercise_id: exercise.exercise_id,
      action: 'increase_reps',
      previous_weight: workingWeight,
      suggested_weight: workingWeight,
      previous_reps: minReps,
      suggested_reps: minReps + 1,
      reason: `Cleared ${exercise.target_reps_max} reps across all sets. Push for ${minReps + 1} reps.`,
    };
  }

  // 2. Missed target rep floor -> deload if missed in 2 consecutive sessions or extreme RPE, else hold
  const missedLatestFloor = latestSets.some(
    (s) => s.reps < exercise.target_reps_min,
  );
  if (missedLatestFloor) {
    const previousSession = sessions[1];
    const missedPreviousFloor =
      previousSession !== undefined &&
      previousSession.some((s) => s.reps < exercise.target_reps_min);
    const extremeFatigue = avgRpe !== null && avgRpe >= 9.5;

    if ((missedPreviousFloor || extremeFatigue) && workingWeight > 0) {
      const step = increment > 0 ? increment : unitPref === 'kg' ? 2.5 : 5;
      let deloadWeight = roundToStep(workingWeight * 0.9, step);
      if (deloadWeight >= workingWeight) {
        deloadWeight = Math.max(0, roundToStep(workingWeight - step, step));
      }
      return {
        exercise_id: exercise.exercise_id,
        action: 'deload',
        previous_weight: workingWeight,
        suggested_weight: deloadWeight,
        previous_reps: minReps,
        suggested_reps: exercise.target_reps_min,
        reason: missedPreviousFloor
          ? `Missed ${exercise.target_reps_min}-rep floor two sessions in a row. Deload ~10% to rebuild form.`
          : `Missed rep target at RPE ${avgRpe?.toFixed(1)}. Deload ~10% to recover.`,
      };
    }

    return {
      exercise_id: exercise.exercise_id,
      action: 'hold',
      previous_weight: workingWeight,
      suggested_weight: workingWeight,
      previous_reps: minReps,
      suggested_reps: exercise.target_reps_min,
      reason: `Fell short of ${exercise.target_reps_min} reps on at least one set. Hold ${workingWeight}${unitPref} and match all reps.`,
    };
  }

  // 3. Inside target rep window -> add +1 rep unless RPE indicates near-failure
  if (avgRpe !== null && avgRpe >= 9.5) {
    return {
      exercise_id: exercise.exercise_id,
      action: 'hold',
      previous_weight: workingWeight,
      suggested_weight: workingWeight,
      previous_reps: minReps,
      suggested_reps: minReps,
      reason: `High effort (RPE ${avgRpe.toFixed(1)}). Hold ${workingWeight}${unitPref} x ${minReps} to consolidate.`,
    };
  }

  const nextReps = Math.min(exercise.target_reps_max, minReps + 1);
  return {
    exercise_id: exercise.exercise_id,
    action: 'increase_reps',
    previous_weight: workingWeight,
    suggested_weight: workingWeight,
    previous_reps: minReps,
    suggested_reps: nextReps,
    reason: `Solid sets at ${workingWeight}${unitPref}. Aim for ${nextReps} reps per set.`,
  };
}

export function calculateRoutineOverload(
  routine: Routine,
  logsByExercise: Map<string, ExerciseLog[]>,
  unitPref: UnitPreference,
): OverloadRecommendation[] {
  const results: OverloadRecommendation[] = [];

  for (const routineExercise of routine.exercises) {
    const logs = logsByExercise.get(routineExercise.exercise_id) ?? [];
    const recommendation = calculateOverloadRecommendation({
      exercise: routineExercise,
      recentLogs: logs,
      unitPref,
    });
    if (recommendation) {
      results.push(recommendation);
    }
  }

  return results;
}
