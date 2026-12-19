import { getExerciseById } from '@/data';
import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from '@/lib/fitnessLabels';
import type {
  EquipmentType,
  Exercise,
  MuscleGroup,
  Routine,
  RoutineExercise,
} from '@/types';

export interface ExerciseFilterOptions {
  query?: string;
  muscleGroup?: MuscleGroup | 'all';
  equipment?: EquipmentType | 'all';
}

export function filterExerciseCatalog(
  exercises: readonly Exercise[],
  options: ExerciseFilterOptions,
): Exercise[] {
  const query = (options.query ?? '').trim().toLowerCase();
  const muscleGroup = options.muscleGroup ?? 'all';
  const equipment = options.equipment ?? 'all';

  return exercises.filter((exercise) => {
    if (muscleGroup !== 'all' && exercise.muscle_group !== muscleGroup) {
      return false;
    }
    if (equipment !== 'all' && exercise.equipment !== equipment) {
      return false;
    }
    if (!query) return true;

    const muscleLabel = MUSCLE_GROUP_LABELS[exercise.muscle_group].toLowerCase();
    const equipLabel = EQUIPMENT_LABELS[exercise.equipment].toLowerCase();

    return (
      exercise.name.toLowerCase().includes(query) ||
      exercise.id.toLowerCase().includes(query) ||
      muscleLabel.includes(query) ||
      equipLabel.includes(query) ||
      exercise.movement_pattern.replace(/_/g, ' ').toLowerCase().includes(query)
    );
  });
}

export function createRoutineExerciseFromCatalog(exercise: Exercise): RoutineExercise {
  const isCompound =
    exercise.movement_pattern !== 'isolation' &&
    exercise.movement_pattern !== 'core_stability' &&
    exercise.movement_pattern !== 'core_flexion';

  return {
    exercise_id: exercise.id,
    target_sets: 3,
    target_reps_min: exercise.default_rep_range.min,
    target_reps_max: exercise.default_rep_range.max,
    rest_seconds: isCompound ? 90 : 60,
  };
}

export function reorderRoutineExercises(
  exercises: readonly RoutineExercise[],
  index: number,
  direction: 'up' | 'down',
): RoutineExercise[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (
    index < 0 ||
    index >= exercises.length ||
    targetIndex < 0 ||
    targetIndex >= exercises.length
  ) {
    return [...exercises];
  }

  const next = [...exercises];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function updateRoutineExerciseField(
  exercises: readonly RoutineExercise[],
  index: number,
  patch: Partial<
    Pick<
      RoutineExercise,
      'target_sets' | 'target_reps_min' | 'target_reps_max' | 'rest_seconds'
    >
  >,
): RoutineExercise[] {
  if (index < 0 || index >= exercises.length) {
    return [...exercises];
  }

  return exercises.map((item, idx) => {
    if (idx !== index) return item;

    const target_sets =
      patch.target_sets !== undefined
        ? clampInt(patch.target_sets, 1, 10)
        : item.target_sets;
    let target_reps_min =
      patch.target_reps_min !== undefined
        ? clampInt(patch.target_reps_min, 1, 50)
        : item.target_reps_min;
    let target_reps_max =
      patch.target_reps_max !== undefined
        ? clampInt(patch.target_reps_max, 1, 100)
        : item.target_reps_max;

    if (patch.target_reps_min !== undefined && target_reps_max < target_reps_min) {
      target_reps_max = target_reps_min;
    } else if (patch.target_reps_max !== undefined && target_reps_min > target_reps_max) {
      target_reps_min = target_reps_max;
    }

    const rest_seconds =
      patch.rest_seconds !== undefined
        ? clampInt(patch.rest_seconds, 15, 300)
        : item.rest_seconds;

    return {
      ...item,
      target_sets,
      target_reps_min,
      target_reps_max,
      rest_seconds,
    };
  });
}

export function getRoutineMuscleGroups(routine: Pick<Routine, 'exercises'>): MuscleGroup[] {
  const seen = new Set<MuscleGroup>();
  const ordered: MuscleGroup[] = [];

  for (const item of routine.exercises) {
    const meta = getExerciseById(item.exercise_id);
    if (!meta || seen.has(meta.muscle_group)) continue;
    seen.add(meta.muscle_group);
    ordered.push(meta.muscle_group);
  }

  return ordered;
}

export function getNextAvailableDayIndex(routines: readonly Pick<Routine, 'day_index'>[]): number {
  const used = new Set(routines.map((r) => r.day_index));
  // Prefer Monday (1) through Saturday (6), then Sunday (0)
  const preferenceOrder = [1, 2, 3, 4, 5, 6, 0];
  for (const day of preferenceOrder) {
    if (!used.has(day)) return day;
  }
  return 1;
}
