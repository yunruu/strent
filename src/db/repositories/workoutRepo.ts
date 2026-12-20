import { type StrentDatabase, strentDb } from '@/db/database';
import {
  createSyncRecord,
  isActiveRecord,
  nowIso,
  softDeleteFields,
  touchSyncFields,
} from '@/db/syncHelpers';
import type {
  ExerciseLog,
  SyncCreateInput,
  SyncUpdateInput,
  WorkoutSession,
} from '@/types';

export async function createSession(
  input: SyncCreateInput<WorkoutSession>,
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession> {
  const record = createSyncRecord<WorkoutSession>(input);
  await db.workout_sessions.add(record);
  return record;
}

export async function getSessionById(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession | undefined> {
  const record = await db.workout_sessions.get(id);
  return isActiveRecord(record) ? record : undefined;
}

export async function getActiveSession(
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession | undefined> {
  const active = await db.workout_sessions
    .filter((session) => session.deleted_at === null && session.completed_at === null)
    .toArray();
  if (active.length === 0) return undefined;
  active.sort((a, b) => b.started_at.localeCompare(a.started_at));
  return active[0];
}

export async function listCompletedSessions(
  limit?: number,
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession[]> {
  const completed = await db.workout_sessions
    .filter((session) => session.deleted_at === null && session.completed_at !== null)
    .toArray();
  completed.sort((a, b) =>
    (b.completed_at ?? '').localeCompare(a.completed_at ?? ''),
  );
  return limit !== undefined ? completed.slice(0, limit) : completed;
}

export async function updateSession(
  id: string,
  patch: SyncUpdateInput<WorkoutSession>,
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession | undefined> {
  const existing = await getSessionById(id, db);
  if (!existing) return undefined;

  const updated: WorkoutSession = {
    ...existing,
    ...patch,
    ...touchSyncFields(),
  };
  await db.workout_sessions.put(updated);
  return updated;
}

export async function completeSession(
  id: string,
  summary: {
    completed_at?: string;
    duration_seconds: number;
    total_volume: number;
    notes?: string;
  },
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession | undefined> {
  return updateSession(
    id,
    {
      completed_at: summary.completed_at ?? nowIso(),
      duration_seconds: summary.duration_seconds,
      total_volume: summary.total_volume,
      ...(summary.notes !== undefined ? { notes: summary.notes } : {}),
    },
    db,
  );
}

export async function softDeleteSession(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<boolean> {
  return db.transaction('rw', db.workout_sessions, db.exercise_logs, async () => {
    const existing = await getSessionById(id, db);
    if (!existing) return false;

    const deletedPatch = softDeleteFields();
    await db.workout_sessions.put({ ...existing, ...deletedPatch });

    const sessionLogs = await db.exercise_logs
      .where('session_id')
      .equals(id)
      .filter((log) => log.deleted_at === null)
      .toArray();

    if (sessionLogs.length > 0) {
      await db.exercise_logs.bulkPut(
        sessionLogs.map((log) => ({ ...log, ...deletedPatch })),
      );
    }
    return true;
  });
}

export async function listUnsyncedSessions(
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession[]> {
  return db.workout_sessions.filter((session) => !session.is_synced).toArray();
}

export async function addExerciseLog(
  input: SyncCreateInput<ExerciseLog>,
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog> {
  const record = createSyncRecord<ExerciseLog>(input);
  await db.exercise_logs.add(record);
  return record;
}

export async function bulkAddExerciseLogs(
  inputs: Array<SyncCreateInput<ExerciseLog>>,
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog[]> {
  const records = inputs.map((input) => createSyncRecord<ExerciseLog>(input));
  if (records.length > 0) {
    await db.exercise_logs.bulkAdd(records);
  }
  return records;
}

export async function getLogsBySession(
  sessionId: string,
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog[]> {
  const logs = await db.exercise_logs
    .where('session_id')
    .equals(sessionId)
    .filter((log) => log.deleted_at === null)
    .toArray();
  return logs.sort((a, b) => a.set_number - b.set_number);
}

export async function getRecentLogsForExercise(
  exerciseId: string,
  sessionLimit = 3,
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog[]> {
  const logs = await db.exercise_logs
    .where('exercise_id')
    .equals(exerciseId)
    .filter((log) => log.deleted_at === null && log.is_completed)
    .toArray();

  if (logs.length === 0) return [];

  const sessionIds = [...new Set(logs.map((log) => log.session_id))];
  const sessions = await db.workout_sessions.bulkGet(sessionIds);
  const completedSessionTime = new Map<string, string>();

  for (const session of sessions) {
    if (session && session.deleted_at === null && session.completed_at !== null) {
      completedSessionTime.set(session.id, session.completed_at);
    }
  }

  const orderedSessionIds = [...completedSessionTime.entries()]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, sessionLimit)
    .map(([sessionId]) => sessionId);

  const allowedSessions = new Set(orderedSessionIds);
  const sessionRank = new Map(orderedSessionIds.map((id, idx) => [id, idx]));

  return logs
    .filter((log) => allowedSessions.has(log.session_id))
    .sort((a, b) => {
      const rankDiff = (sessionRank.get(a.session_id) ?? 0) - (sessionRank.get(b.session_id) ?? 0);
      return rankDiff !== 0 ? rankDiff : a.set_number - b.set_number;
    });
}

export async function getBestSetForExercise(
  exerciseId: string,
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog | undefined> {
  const logs = await db.exercise_logs
    .where('exercise_id')
    .equals(exerciseId)
    .filter((log) => log.deleted_at === null && log.is_completed)
    .toArray();

  if (logs.length === 0) return undefined;

  return logs.reduce((best, current) => {
    if (current.weight > best.weight) return current;
    if (current.weight === best.weight && current.reps > best.reps) return current;
    return best;
  });
}

export async function updateExerciseLog(
  id: string,
  patch: SyncUpdateInput<ExerciseLog>,
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog | undefined> {
  const existing = await db.exercise_logs.get(id);
  if (!isActiveRecord(existing)) return undefined;

  const updated: ExerciseLog = {
    ...existing,
    ...patch,
    ...touchSyncFields(),
  };
  await db.exercise_logs.put(updated);
  return updated;
}

export async function softDeleteExerciseLog(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<boolean> {
  const existing = await db.exercise_logs.get(id);
  if (!isActiveRecord(existing)) return false;

  await db.exercise_logs.put({
    ...existing,
    ...softDeleteFields(),
  });
  return true;
}

export async function listCompletedLogsForExercise(
  exerciseId: string,
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog[]> {
  const logs = await db.exercise_logs
    .where('exercise_id')
    .equals(exerciseId)
    .filter((log) => log.deleted_at === null && log.is_completed)
    .toArray();

  if (logs.length === 0) return [];

  const sessionIds = [...new Set(logs.map((log) => log.session_id))];
  const sessions = await db.workout_sessions.bulkGet(sessionIds);
  const completedSessionTime = new Map<string, string>();

  for (const session of sessions) {
    if (session && session.deleted_at === null && session.completed_at !== null) {
      completedSessionTime.set(session.id, session.completed_at);
    }
  }

  return logs
    .filter((log) => completedSessionTime.has(log.session_id))
    .sort((a, b) => {
      const timeDiff = (completedSessionTime.get(b.session_id) ?? '').localeCompare(
        completedSessionTime.get(a.session_id) ?? '',
      );
      return timeDiff !== 0 ? timeDiff : a.set_number - b.set_number;
    });
}

export async function listAllCompletedLogs(
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog[]> {
  const completedSessions = await listCompletedSessions(undefined, db);
  if (completedSessions.length === 0) return [];

  const sessionTime = new Map<string, string>();
  for (const session of completedSessions) {
    if (session.completed_at) {
      sessionTime.set(session.id, session.completed_at);
    }
  }

  const logs = await db.exercise_logs
    .filter(
      (log) =>
        log.deleted_at === null && log.is_completed && sessionTime.has(log.session_id),
    )
    .toArray();

  return logs.sort((a, b) => {
    const timeDiff = (sessionTime.get(b.session_id) ?? '').localeCompare(
      sessionTime.get(a.session_id) ?? '',
    );
    return timeDiff !== 0 ? timeDiff : a.set_number - b.set_number;
  });
}

export async function listUnsyncedLogs(
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog[]> {
  return db.exercise_logs.filter((log) => !log.is_synced).toArray();
}

export async function listAllSessions(
  db: StrentDatabase = strentDb,
): Promise<WorkoutSession[]> {
  return db.workout_sessions.toArray();
}

export async function listAllLogs(
  db: StrentDatabase = strentDb,
): Promise<ExerciseLog[]> {
  return db.exercise_logs.toArray();
}

export async function replaceAllWorkoutRecords(
  sessions: WorkoutSession[],
  logs: ExerciseLog[],
  db: StrentDatabase = strentDb,
): Promise<void> {
  await db.transaction('rw', db.workout_sessions, db.exercise_logs, async () => {
    await db.workout_sessions.clear();
    await db.exercise_logs.clear();
    if (sessions.length > 0) {
      await db.workout_sessions.bulkPut(sessions);
    }
    if (logs.length > 0) {
      await db.exercise_logs.bulkPut(logs);
    }
  });
}

export const workoutRepo = {
  createSession,
  getSessionById,
  getActiveSession,
  listCompletedSessions,
  updateSession,
  completeSession,
  softDeleteSession,
  listUnsyncedSessions,
  listAllSessions,
  addExerciseLog,
  bulkAddExerciseLogs,
  getLogsBySession,
  getRecentLogsForExercise,
  getBestSetForExercise,
  listCompletedLogsForExercise,
  listAllCompletedLogs,
  updateExerciseLog,
  softDeleteExerciseLog,
  listUnsyncedLogs,
  listAllLogs,
  replaceAllWorkoutRecords,
};
