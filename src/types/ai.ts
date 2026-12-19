import type { EquipmentType } from '@/types/profile';
import type { Routine, RoutineExercise } from '@/types/routine';
import type { ExerciseLog, WorkoutSession } from '@/types/workout';
import type { PetState } from '@/types/pet';
import type { UserProfile } from '@/types/profile';

export type OverloadAction = 'increase_weight' | 'increase_reps' | 'hold' | 'deload';

export interface OverloadRecommendation {
  exercise_id: string;
  action: OverloadAction;
  previous_weight: number;
  suggested_weight: number;
  previous_reps: number;
  suggested_reps: number;
  reason: string;
}

export type AdjustmentChip = 'progressive_overload' | 'swap_equipment' | 'low_energy';

export interface PreWorkoutAdjustmentRequest {
  routine: Routine;
  chips: AdjustmentChip[];
  unavailable_equipment?: EquipmentType[];
  note?: string;
}

export interface RoutineDiffItem {
  original_exercise_id: string;
  updated_exercise_id: string;
  original_weight?: number;
  suggested_weight?: number;
  original_sets: number;
  suggested_sets: number;
  original_reps_min: number;
  original_reps_max: number;
  suggested_reps_min: number;
  suggested_reps_max: number;
  reason: string;
}

export interface PreWorkoutAdjustmentResult {
  exercises: RoutineExercise[];
  diffs: RoutineDiffItem[];
  coaching_tip: string;
  source: 'llm' | 'fallback';
}

export interface LLMWorkerProgress {
  status: 'initiate' | 'download' | 'progress' | 'done' | 'ready' | 'inferring' | 'disposed';
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
  message?: string;
}

export interface LLMWorkerRequest {
  id: string;
  systemPrompt: string;
  userPrompt: string;
  maxNewTokens?: number;
}

export interface LLMWorkerResponse {
  id: string;
  type: 'progress' | 'result' | 'error';
  progress?: LLMWorkerProgress;
  text?: string;
  backend?: 'webgpu' | 'wasm';
  error?: string;
}

export interface BackupPayload {
  version: 1;
  exported_at: string;
  user_profiles: UserProfile[];
  routines: Routine[];
  workout_sessions: WorkoutSession[];
  exercise_logs: ExerciseLog[];
  pet_state: PetState[];
}
