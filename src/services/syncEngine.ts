import { supabase } from '../lib/supabaseClient';
import { wordsRepo } from '../db/wordsRepository';
import type { WordItem } from '../types/word';

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error';

class SyncEngine {
  private lastSyncKey = 'deckly_last_synced_at';
  private syncTimeout: ReturnType<typeof setTimeout> | null = null;
  private listeners: Set<(state: SyncState, pendingCount: number) => void> = new Set();
  private currentState: SyncState = navigator.onLine ? 'synced' : 'offline';

  subscribe(listener: (state: SyncState, pendingCount: number) => void) {
    this.listeners.add(listener);
    this.notify();
    return () => this.listeners.delete(listener);
  }

  private notify(pendingCount = 0) {
    this.listeners.forEach(fn => fn(this.currentState, pendingCount));
  }

  async syncAll(userId: string): Promise<{ success: boolean; error?: string }> {
    if (!navigator.onLine || !userId) {
      this.currentState = 'offline';
      const pending = await wordsRepo.getPendingSyncWords();
      this.notify(pending.length);
      return { success: false, error: 'Offline' };
    }

    try {
      this.currentState = 'syncing';
      this.notify();

      // 1. Push Phase
      const pendingWords = await wordsRepo.getPendingSyncWords();
      if (pendingWords.length > 0) {
        const payload = pendingWords.map(({ sync_status, ...rest }) => rest);
        const { error: pushError } = await supabase.from('words').upsert(payload);
        if (pushError) throw pushError;
        await wordsRepo.markWordsSynced(pendingWords.map(w => w.id));
      }

      // 2. Pull Phase
      const lastSync = localStorage.getItem(this.lastSyncKey) || new Date(0).toISOString();
      const { data: remoteWords, error: pullError } = await supabase
        .from('words')
        .select('*')
        .eq('user_id', userId)
        .gt('updated_at', lastSync);

      if (pullError) throw pullError;

      if (remoteWords && remoteWords.length > 0) {
        await wordsRepo.upsertRemoteWords(remoteWords as WordItem[]);
      }

      localStorage.setItem(this.lastSyncKey, new Date().toISOString());
      this.currentState = 'synced';
      this.notify(0);
      return { success: true };
    } catch (err: any) {
      console.error('Sync failed:', err);
      this.currentState = 'error';
      const pending = await wordsRepo.getPendingSyncWords();
      this.notify(pending.length);
      return { success: false, error: err?.message || 'Sync failed' };
    }
  }

  triggerDebouncedSync(userId: string) {
    if (this.syncTimeout) clearTimeout(this.syncTimeout);
    this.syncTimeout = setTimeout(() => {
      this.syncAll(userId);
    }, 2000);
  }
}

export const syncEngine = new SyncEngine();
