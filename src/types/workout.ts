import type { SyncMetadata } from '@/types/sync';

export interface WorkoutSession extends SyncMetadata {
  routine_id: string | null;
  started_at: string;
  completed_at: string | null;
  duration_seconds: number;
  total_volume: number;
  notes: string;
}

export interface ExerciseLog extends SyncMetadata {
  session_id: string;
  exercise_id: string;
  set_number: number;
  weight: number;
  reps: number;
  rpe: number | null;
  is_completed: boolean;
  is_pr: boolean;
}
