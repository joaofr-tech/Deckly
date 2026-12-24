export type WordStatus = 'active' | 'mastered';
export type SyncStatus = 'synced' | 'pending_sync';

export interface WordItem {
  id: string;
  user_id: string;
  word: string;
  notes?: string | null;
  status: WordStatus;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
  sync_status?: SyncStatus;
}
