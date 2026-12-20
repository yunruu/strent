import type { StrentDatabase } from '@/db/database';
import { petRepo, profileRepo, routineRepo, workoutRepo } from '@/db/repositories';
import { disposeActiveAIWorkers } from '@/services/aiService';
import type {
  BackupPayload,
  ExerciseLog,
  PetMood,
  PetState,
  Routine,
  UnitPreference,
  UserProfile,
  WorkoutSession,
} from '@/types';

const VALID_PET_MOODS: ReadonlySet<string> = new Set<PetMood>([
  'thriving',
  'hungry',
  'tired',
  'sick',
]);

const VALID_UNIT_PREFS: ReadonlySet<string> = new Set<UnitPreference>(['kg', 'lbs']);

const AI_CACHE_NAME_PATTERN = /(transformers|huggingface|hf-|onnx|xenova|webllm|model)/i;

export interface ExportBackupResult {
  filename: string;
  json: string;
  payload: BackupPayload;
}

export type BackupValidationResult =
  | { ok: true; payload: BackupPayload }
  | { ok: false; error: string };

export interface ImportBackupCounts {
  profiles: number;
  routines: number;
  sessions: number;
  logs: number;
  pets: number;
}

export type ImportBackupResult =
  | { ok: true; counts: ImportBackupCounts; message: string }
  | { ok: false; error: string };

export interface ClearAICacheResult {
  ok: boolean;
  clearedCount: number;
  clearedNames: string[];
  message: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

function hasValidSyncMetadata(record: unknown): record is Record<string, unknown> {
  if (!isPlainObject(record)) return false;
  if (typeof record.id !== 'string' || record.id.trim().length === 0) return false;
  if (!isIsoString(record.updated_at)) return false;
  if (record.deleted_at !== null && !isIsoString(record.deleted_at)) return false;
  if (typeof record.is_synced !== 'boolean') return false;
  return true;
}

function isValidProfile(record: unknown): record is UserProfile {
  if (!hasValidSyncMetadata(record)) return false;
  if (!Array.isArray(record.scheduled_days)) return false;
  if (!Array.isArray(record.equipment)) return false;
  if (typeof record.unit_pref !== 'string' || !VALID_UNIT_PREFS.has(record.unit_pref)) {
    return false;
  }
  if (typeof record.age !== 'number' || !Number.isFinite(record.age)) return false;
  if (
    record.weight !== undefined &&
    record.weight !== null &&
    (typeof record.weight !== 'number' || !Number.isFinite(record.weight) || record.weight <= 0)
  ) {
    return false;
  }
  if (typeof record.days_per_week !== 'number' || !Number.isFinite(record.days_per_week)) {
    return false;
  }
  return true;
}

function isValidRoutine(record: unknown): record is Routine {
  if (!hasValidSyncMetadata(record)) return false;
  if (typeof record.name !== 'string') return false;
  if (typeof record.day_index !== 'number' || !Number.isInteger(record.day_index)) return false;
  if (!Array.isArray(record.exercises)) return false;
  return record.exercises.every(
    (ex) =>
      isPlainObject(ex) &&
      typeof ex.exercise_id === 'string' &&
      typeof ex.target_sets === 'number' &&
      typeof ex.target_reps_min === 'number' &&
      typeof ex.target_reps_max === 'number' &&
      typeof ex.rest_seconds === 'number',
  );
}

function isValidWorkoutSession(record: unknown): record is WorkoutSession {
  if (!hasValidSyncMetadata(record)) return false;
  if (record.routine_id !== null && typeof record.routine_id !== 'string') return false;
  if (!isIsoString(record.started_at)) return false;
  if (record.completed_at !== null && !isIsoString(record.completed_at)) return false;
  if (typeof record.duration_seconds !== 'number' || !Number.isFinite(record.duration_seconds)) {
    return false;
  }
  if (typeof record.total_volume !== 'number' || !Number.isFinite(record.total_volume)) {
    return false;
  }
  return typeof record.notes === 'string';
}

function isValidExerciseLog(record: unknown): record is ExerciseLog {
  if (!hasValidSyncMetadata(record)) return false;
  if (typeof record.session_id !== 'string' || typeof record.exercise_id !== 'string') {
    return false;
  }
  if (typeof record.set_number !== 'number' || !Number.isFinite(record.set_number)) return false;
  if (typeof record.weight !== 'number' || !Number.isFinite(record.weight)) return false;
  if (typeof record.reps !== 'number' || !Number.isFinite(record.reps)) return false;
  if (record.rpe !== null && (typeof record.rpe !== 'number' || !Number.isFinite(record.rpe))) {
    return false;
  }
  return typeof record.is_completed === 'boolean' && typeof record.is_pr === 'boolean';
}

function isValidPetState(record: unknown): record is PetState {
  if (!hasValidSyncMetadata(record)) return false;
  if (typeof record.name !== 'string') return false;
  if (typeof record.health !== 'number' || !Number.isFinite(record.health)) return false;
  if (typeof record.mood !== 'string' || !VALID_PET_MOODS.has(record.mood)) return false;
  if (typeof record.coins !== 'number' || !Number.isFinite(record.coins)) return false;
  if (typeof record.xp !== 'number' || !Number.isFinite(record.xp)) return false;
  if (typeof record.streak_count !== 'number' || !Number.isFinite(record.streak_count)) {
    return false;
  }
  if (!isPlainObject(record.equipped_items)) return false;
  if (!Array.isArray(record.owned_item_ids)) return false;
  if (record.vacation_shield_until !== null && !isIsoString(record.vacation_shield_until)) {
    return false;
  }
  return isIsoString(record.last_evaluated_at);
}

export function formatBackupFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `strent-backup-${year}-${month}-${day}.json`;
}

export async function buildBackupPayload(db?: StrentDatabase): Promise<BackupPayload> {
  const [user_profiles, routines, workout_sessions, exercise_logs, pet_state] =
    await Promise.all([
      profileRepo.listAll(db),
      routineRepo.listAll(db),
      workoutRepo.listAllSessions(db),
      workoutRepo.listAllLogs(db),
      petRepo.listAll(db),
    ]);

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    user_profiles,
    routines,
    workout_sessions,
    exercise_logs,
    pet_state,
  };
}

export async function serializeBackupData(db?: StrentDatabase): Promise<string> {
  const payload = await buildBackupPayload(db);
  return JSON.stringify(payload, null, 2);
}

export async function exportAllData(db?: StrentDatabase): Promise<ExportBackupResult> {
  const payload = await buildBackupPayload(db);
  const json = JSON.stringify(payload, null, 2);
  const filename = formatBackupFilename();

  if (
    typeof document !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const blob = new Blob([json], { type: 'application/json' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  return { filename, json, payload };
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }

  if (raw.version !== 1) {
    return {
      ok: false,
      error: `Unsupported backup version: ${String(raw.version ?? 'missing')}. Expected version 1.`,
    };
  }

  if (!isIsoString(raw.exported_at)) {
    return { ok: false, error: 'Backup is missing a valid exported_at timestamp.' };
  }

  const requiredTables = [
    'user_profiles',
    'routines',
    'workout_sessions',
    'exercise_logs',
    'pet_state',
  ] as const;

  for (const table of requiredTables) {
    if (!Array.isArray(raw[table])) {
      return { ok: false, error: `Backup table "${table}" must be an array.` };
    }
  }

  if (!(raw.user_profiles as unknown[]).every(isValidProfile)) {
    return { ok: false, error: 'One or more user_profiles records are invalid.' };
  }
  if (!(raw.routines as unknown[]).every(isValidRoutine)) {
    return { ok: false, error: 'One or more routines records are invalid.' };
  }
  if (!(raw.workout_sessions as unknown[]).every(isValidWorkoutSession)) {
    return { ok: false, error: 'One or more workout_sessions records are invalid.' };
  }
  if (!(raw.exercise_logs as unknown[]).every(isValidExerciseLog)) {
    return { ok: false, error: 'One or more exercise_logs records are invalid.' };
  }
  if (!(raw.pet_state as unknown[]).every(isValidPetState)) {
    return { ok: false, error: 'One or more pet_state records are invalid.' };
  }

  return {
    ok: true,
    payload: {
      version: 1,
      exported_at: raw.exported_at,
      user_profiles: raw.user_profiles as UserProfile[],
      routines: raw.routines as Routine[],
      workout_sessions: raw.workout_sessions as WorkoutSession[],
      exercise_logs: raw.exercise_logs as ExerciseLog[],
      pet_state: raw.pet_state as PetState[],
    },
  };
}

export async function importAllData(
  jsonString: string,
  db?: StrentDatabase,
): Promise<ImportBackupResult> {
  if (typeof jsonString !== 'string' || jsonString.trim().length === 0) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Select a valid Strent backup file.' };
  }

  const validation = validateBackupPayload(parsed);
  if (!validation.ok) {
    return validation;
  }

  const { payload } = validation;

  await Promise.all([
    profileRepo.replaceAllRecords(payload.user_profiles, db),
    routineRepo.replaceAllRecords(payload.routines, db),
    workoutRepo.replaceAllWorkoutRecords(payload.workout_sessions, payload.exercise_logs, db),
    petRepo.replaceAllRecords(payload.pet_state, db),
  ]);

  const counts: ImportBackupCounts = {
    profiles: payload.user_profiles.filter((item) => item.deleted_at === null).length,
    routines: payload.routines.filter((item) => item.deleted_at === null).length,
    sessions: payload.workout_sessions.filter((item) => item.deleted_at === null).length,
    logs: payload.exercise_logs.filter((item) => item.deleted_at === null).length,
    pets: payload.pet_state.filter((item) => item.deleted_at === null).length,
  };

  return {
    ok: true,
    counts,
    message: `Restored ${counts.routines} routines, ${counts.sessions} workouts, and ${counts.logs} sets.`,
  };
}

export async function clearAICache(): Promise<ClearAICacheResult> {
  disposeActiveAIWorkers();

  if (typeof globalThis.caches === 'undefined') {
    return {
      ok: true,
      clearedCount: 0,
      clearedNames: [],
      message: 'Browser Cache Storage is unavailable in this environment.',
    };
  }

  const keys = await globalThis.caches.keys();
  const matchingKeys = keys.filter(
    (name) => !name.startsWith('workbox-') && AI_CACHE_NAME_PATTERN.test(name),
  );

  const clearedNames: string[] = [];
  for (const cacheName of matchingKeys) {
    const deleted = await globalThis.caches.delete(cacheName);
    if (deleted) {
      clearedNames.push(cacheName);
    }
  }

  if (clearedNames.length === 0) {
    return {
      ok: true,
      clearedCount: 0,
      clearedNames: [],
      message: 'No cached AI model weights were found.',
    };
  }

  return {
    ok: true,
    clearedCount: clearedNames.length,
    clearedNames,
    message: `Cleared ${clearedNames.length} cached AI model ${clearedNames.length === 1 ? 'store' : 'stores'} to free device storage.`,
  };
}
