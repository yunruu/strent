import type { SyncCreateInput, SyncMetadata } from '@/types';

export function nowIso(): string {
  return new Date().toISOString();
}

export function createSyncRecord<T extends SyncMetadata>(data: SyncCreateInput<T>): T {
  return {
    ...data,
    id: crypto.randomUUID(),
    updated_at: nowIso(),
    deleted_at: null,
    is_synced: false,
  } as T;
}

export function touchSyncFields(): Pick<SyncMetadata, 'updated_at' | 'is_synced'> {
  return {
    updated_at: nowIso(),
    is_synced: false,
  };
}

export function softDeleteFields(): Pick<
  SyncMetadata,
  'deleted_at' | 'updated_at' | 'is_synced'
> {
  const timestamp = nowIso();
  return {
    deleted_at: timestamp,
    updated_at: timestamp,
    is_synced: false,
  };
}

export function isActiveRecord<T extends SyncMetadata>(
  record: T | undefined,
): record is T {
  return record !== undefined && record.deleted_at === null;
}
