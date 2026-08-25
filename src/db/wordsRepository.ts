import { db } from './decklyDb';
import type { WordItem } from '../types/word';

export const wordsRepo = {
  async addWord(userId: string, word: string, notes?: string): Promise<WordItem> {
    const now = new Date().toISOString();
    const item: WordItem = {
      id: crypto.randomUUID(),
      user_id: userId,
      word: word.trim(),
      notes: notes?.trim() || undefined,
      status: 'active',
      created_at: now,
      updated_at: now,
      is_deleted: false,
      sync_status: 'pending_sync'
    };
    await db.words.put(item);
    return item;
  },

  async markMastered(id: string): Promise<void> {
    const now = new Date().toISOString();
    await db.words.update(id, {
      status: 'mastered',
      updated_at: now,
      sync_status: 'pending_sync'
    });
  },

  async requeueWord(id: string): Promise<void> {
    const now = new Date().toISOString();
    await db.words.update(id, {
      status: 'active',
      updated_at: now,
      sync_status: 'pending_sync'
    });
  },

  async restoreToDeck(id: string): Promise<void> {
    const now = new Date().toISOString();
    await db.words.update(id, {
      status: 'active',
      updated_at: now,
      sync_status: 'pending_sync'
    });
  },

  async deleteWord(id: string): Promise<void> {
    const now = new Date().toISOString();
    await db.words.update(id, {
      is_deleted: true,
      updated_at: now,
      sync_status: 'pending_sync'
    });
  },

  async getPendingSyncWords(): Promise<WordItem[]> {
    return db.words.where('sync_status').equals('pending_sync').toArray();
  },

  async markWordsSynced(ids: string[]): Promise<void> {
    await db.transaction('rw', db.words, async () => {
      for (const id of ids) {
        await db.words.update(id, { sync_status: 'synced' });
      }
    });
  },

  async upsertRemoteWords(remoteWords: WordItem[]): Promise<void> {
    await db.transaction('rw', db.words, async () => {
      for (const remote of remoteWords) {
        const local = await db.words.get(remote.id);
        if (!local || new Date(remote.updated_at) >= new Date(local.updated_at)) {
          await db.words.put({
            ...remote,
            sync_status: 'synced'
          });
        }
      }
    });
  },

  async clearUserStore(): Promise<void> {
    await db.words.clear();
  }
};
