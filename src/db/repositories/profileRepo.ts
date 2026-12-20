import { type StrentDatabase, strentDb } from '@/db/database';
import {
  createSyncRecord,
  isActiveRecord,
  softDeleteFields,
  touchSyncFields,
} from '@/db/syncHelpers';
import type { SyncCreateInput, SyncUpdateInput, UserProfile } from '@/types';

export async function createProfile(
  input: SyncCreateInput<UserProfile>,
  db: StrentDatabase = strentDb,
): Promise<UserProfile> {
  const record = createSyncRecord<UserProfile>(input);
  await db.user_profiles.add(record);
  return record;
}

export async function getProfileById(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<UserProfile | undefined> {
  const record = await db.user_profiles.get(id);
  return isActiveRecord(record) ? record : undefined;
}

export async function getActiveProfile(
  db: StrentDatabase = strentDb,
): Promise<UserProfile | undefined> {
  const active = await db.user_profiles
    .filter((profile) => profile.deleted_at === null)
    .toArray();
  if (active.length === 0) return undefined;
  active.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return active[0];
}

export async function updateProfile(
  id: string,
  patch: SyncUpdateInput<UserProfile>,
  db: StrentDatabase = strentDb,
): Promise<UserProfile | undefined> {
  const existing = await getProfileById(id, db);
  if (!existing) return undefined;

  const updated: UserProfile = {
    ...existing,
    ...patch,
    ...touchSyncFields(),
  };
  await db.user_profiles.put(updated);
  return updated;
}

export async function softDeleteProfile(
  id: string,
  db: StrentDatabase = strentDb,
): Promise<boolean> {
  const existing = await getProfileById(id, db);
  if (!existing) return false;

  await db.user_profiles.put({
    ...existing,
    ...softDeleteFields(),
  });
  return true;
}

export async function listUnsyncedProfiles(
  db: StrentDatabase = strentDb,
): Promise<UserProfile[]> {
  return db.user_profiles.filter((profile) => !profile.is_synced).toArray();
}

export async function listAllProfiles(
  db: StrentDatabase = strentDb,
): Promise<UserProfile[]> {
  return db.user_profiles.toArray();
}

export async function replaceAllProfileRecords(
  records: UserProfile[],
  db: StrentDatabase = strentDb,
): Promise<void> {
  await db.transaction('rw', db.user_profiles, async () => {
    await db.user_profiles.clear();
    if (records.length > 0) {
      await db.user_profiles.bulkPut(records);
    }
  });
}

export const profileRepo = {
  create: createProfile,
  getById: getProfileById,
  getActive: getActiveProfile,
  update: updateProfile,
  softDelete: softDeleteProfile,
  listUnsynced: listUnsyncedProfiles,
  listAll: listAllProfiles,
  replaceAllRecords: replaceAllProfileRecords,
};
