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
  swap_exercise_ids?: string[];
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

export type LLMWorkerCommand = 'LOAD_AND_INFER' | 'DISPOSE';

export interface LLMWorkerInferRequest {
  command: 'LOAD_AND_INFER';
  id: string;
  systemPrompt: string;
  userPrompt: string;
  maxNewTokens?: number;
  modelId?: string;
}

export interface LLMWorkerDisposeRequest {
  command: 'DISPOSE';
  id: string;
}

export type LLMWorkerRequest = LLMWorkerInferRequest | LLMWorkerDisposeRequest;

export interface LLMWorkerResponse {
  id: string;
  type: 'progress' | 'result' | 'error' | 'disposed';
  progress?: LLMWorkerProgress;
  text?: string;
  backend?: 'webgpu' | 'wasm';
  error?: string;
}

export interface InitialRoutinesResult {
  routines: Array<Omit<Routine, 'id' | 'updated_at' | 'deleted_at' | 'is_synced'>>;
  source: 'llm' | 'fallback';
  backend?: 'webgpu' | 'wasm';
}

export interface RefineWorkoutContext {
  chips: AdjustmentChip[];
  availableEquipment: EquipmentType[];
  unavailableEquipment?: EquipmentType[];
  swapExerciseIds?: string[];
  injuries?: string;
  unitPref?: UserProfile['unit_pref'];
  weight?: UserProfile['weight'];
  note?: string;
  recentLogsByExercise?: Map<string, ExerciseLog[]>;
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
