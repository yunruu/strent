export interface SyncMetadata {
  id: string;
  updated_at: string;
  deleted_at: string | null;
  is_synced: boolean;
}

export type SyncCreateInput<T extends SyncMetadata> = Omit<T, keyof SyncMetadata>;

export type SyncUpdateInput<T extends SyncMetadata> = Partial<Omit<T, keyof SyncMetadata>>;
