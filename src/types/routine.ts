import type { SyncMetadata } from '@/types/sync';

export interface RoutineExercise {
  exercise_id: string;
  target_sets: number;
  target_reps_min: number;
  target_reps_max: number;
  rest_seconds: number;
}

export interface Routine extends SyncMetadata {
  name: string;
  day_index: number;
  exercises: RoutineExercise[];
}
