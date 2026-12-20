import { type StrentDatabase, strentDb } from '@/db/database';
import {
  createSyncRecord,
  isActiveRecord,
  softDeleteFields,
  touchSyncFields,
} from '@/db/syncHelpers';
import type { Routine, SyncCreateInput, SyncUpdateInput } from '@/types';

export async function createRoutine(
  input: SyncCreateInput<Routine>,
  db: StrentDatabase = strentDb,
): Promise<Routine> {
  const record = createSyncRecord<Routine>(input);
  await db.routines.add(record);
  return record;
}

export async function getRoutineById(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<Routine | undefined> {
  const record = await db.routines.get(id);
  return isActiveRecord(record) ? record : undefined;
}

export async function listRoutines(
  db: StrentDatabase = strentDb,
): Promise<Routine[]> {
  const active = await db.routines
    .filter((routine) => routine.deleted_at === null)
    .toArray();
  return active.sort((a, b) => a.day_index - b.day_index);
}

export async function getRoutineByDayIndex(
  dayIndex: number,
  db: StrentDatabase = strentDb,
): Promise<Routine | undefined> {
  const matches = await db.routines
    .where('day_index')
    .equals(dayIndex)
    .filter((routine) => routine.deleted_at === null)
    .toArray();
  return matches[0];
}

export async function updateRoutine(
  id: string,
  patch: SyncUpdateInput<Routine>,
  db: StrentDatabase = strentDb,
): Promise<Routine | undefined> {
  const existing = await getRoutineById(id, db);
  if (!existing) return undefined;

  const updated: Routine = {
    ...existing,
    ...patch,
    ...touchSyncFields(),
  };
  await db.routines.put(updated);
  return updated;
}

export async function softDeleteRoutine(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<boolean> {
  const existing = await getRoutineById(id, db);
  if (!existing) return false;

  await db.routines.put({
    ...existing,
    ...softDeleteFields(),
  });
  return true;
}

export async function replaceAllRoutines(
  inputs: Array<SyncCreateInput<Routine>>,
  db: StrentDatabase = strentDb,
): Promise<Routine[]> {
  return db.transaction('rw', db.routines, async () => {
    const existing = await db.routines
      .filter((routine) => routine.deleted_at === null)
      .toArray();

    if (existing.length > 0) {
      const deletedPatch = softDeleteFields();
      await db.routines.bulkPut(
        existing.map((routine) => ({ ...routine, ...deletedPatch })),
      );
    }

    const created = inputs.map((input) => createSyncRecord<Routine>(input));
    if (created.length > 0) {
      await db.routines.bulkAdd(created);
    }
    return created.sort((a, b) => a.day_index - b.day_index);
  });
}

export async function listRoutineNamesMap(
  db: StrentDatabase = strentDb,
): Promise<Record<string, string>> {
  const all = await db.routines.toArray();
  const names: Record<string, string> = {};
  for (const routine of all) {
    names[routine.id] = routine.name;
  }
  return names;
}

export async function listUnsyncedRoutines(
  db: StrentDatabase = strentDb,
): Promise<Routine[]> {
  return db.routines.filter((routine) => !routine.is_synced).toArray();
}

export async function listAllRoutines(
  db: StrentDatabase = strentDb,
): Promise<Routine[]> {
  return db.routines.toArray();
}

export async function replaceAllRoutineRecords(
  records: Routine[],
  db: StrentDatabase = strentDb,
): Promise<void> {
  await db.transaction('rw', db.routines, async () => {
    await db.routines.clear();
    if (records.length > 0) {
      await db.routines.bulkPut(records);
    }
  });
}

export const routineRepo = {
  create: createRoutine,
  getById: getRoutineById,
  list: listRoutines,
  listNamesMap: listRoutineNamesMap,
  getByDayIndex: getRoutineByDayIndex,
  update: updateRoutine,
  softDelete: softDeleteRoutine,
  replaceAll: replaceAllRoutines,
  listUnsynced: listUnsyncedRoutines,
  listAll: listAllRoutines,
  replaceAllRecords: replaceAllRoutineRecords,
};
