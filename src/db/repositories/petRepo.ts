import { type StrentDatabase, strentDb } from '@/db/database';
import {
  createSyncRecord,
  isActiveRecord,
  softDeleteFields,
  touchSyncFields,
} from '@/db/syncHelpers';
import type { PetState, SyncCreateInput, SyncUpdateInput } from '@/types';

function clampHealth(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export async function createPetState(
  input: SyncCreateInput<PetState>,
  db: StrentDatabase = strentDb,
): Promise<PetState> {
  const record = createSyncRecord<PetState>({
    ...input,
    health: clampHealth(input.health),
  });
  await db.pet_state.add(record);
  return record;
}

export async function getPetStateById(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<PetState | undefined> {
  const record = await db.pet_state.get(id);
  return isActiveRecord(record) ? record : undefined;
}

export async function getActivePetState(
  db: StrentDatabase = strentDb,
): Promise<PetState | undefined> {
  const active = await db.pet_state
    .filter((pet) => pet.deleted_at === null)
    .toArray();
  if (active.length === 0) return undefined;
  active.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return active[0];
}

export async function updatePetState(
  id: string,
  patch: SyncUpdateInput<PetState>,
  db: StrentDatabase = strentDb,
): Promise<PetState | undefined> {
  const existing = await getPetStateById(id, db);
  if (!existing) return undefined;

  const updated: PetState = {
    ...existing,
    ...patch,
    health: patch.health !== undefined ? clampHealth(patch.health) : existing.health,
    ...touchSyncFields(),
  };
  await db.pet_state.put(updated);
  return updated;
}

export async function softDeletePetState(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<boolean> {
  const existing = await getPetStateById(id, db);
  if (!existing) return false;

  await db.pet_state.put({
    ...existing,
    ...softDeleteFields(),
  });
  return true;
}

export async function listUnsyncedPetStates(
  db: StrentDatabase = strentDb,
): Promise<PetState[]> {
  return db.pet_state.filter((pet) => !pet.is_synced).toArray();
}

export async function listAllPetStates(
  db: StrentDatabase = strentDb,
): Promise<PetState[]> {
  return db.pet_state.toArray();
}

export async function replaceAllPetRecords(
  records: PetState[],
  db: StrentDatabase = strentDb,
): Promise<void> {
  await db.transaction('rw', db.pet_state, async () => {
    await db.pet_state.clear();
    if (records.length > 0) {
      await db.pet_state.bulkPut(
        records.map((record) => ({
          ...record,
          health: clampHealth(record.health),
        })),
      );
    }
  });
}

export const petRepo = {
  create: createPetState,
  getById: getPetStateById,
  getActive: getActivePetState,
  update: updatePetState,
  softDelete: softDeletePetState,
  listUnsynced: listUnsyncedPetStates,
  listAll: listAllPetStates,
  replaceAllRecords: replaceAllPetRecords,
};
