import { db, GUEST_ID } from './decklyDb';
import { scheduleOf } from '../lib/schedule';
import { now } from '../lib/serverClock';
import type { Schedule, WordItem } from '../types/word';

/**
 * Every change is later than the version it replaces, whatever this device's clock says.
 * It also writes the schedule in full: the one of a "mastered" word depends on `updated_at`, which changes here.
 */
async function change(id: string, fields: Partial<WordItem>): Promise<void> {
  await db.words.where('id').equals(id).modify(word => {
    const updated_at = new Date(Math.max(now(), Date.parse(word.updated_at) + 1)).toISOString();
    Object.assign(word, scheduleOf(word), { status: 'active' }, fields, { updated_at, sync_status: 'pending_sync' });
  });
}

const pendingOf = (userId: string) =>
  db.words.where('sync_status').equals('pending_sync').and(w => w.user_id === userId);

export const wordsRepo = {
  async addWord(userId: string, word: string, notes?: string): Promise<WordItem> {
    const createdAt = new Date(now()).toISOString();
    const item: WordItem = {
      id: crypto.randomUUID(),
      user_id: userId,
      word: word.trim(),
      notes: notes?.trim() || undefined,
      status: 'active',
      created_at: createdAt,
      updated_at: createdAt,
      is_deleted: false,
      sync_status: 'pending_sync'
    };
    await db.words.put(item);
    return item;
  },

  saveSchedule: (id: string, schedule: Schedule) => change(id, schedule),
  async updateWord(id: string, word: string, notes?: string): Promise<void> {
    const trimmed = word.trim();
    await db.words.where('id').equals(id).modify(existing => {
      const updated_at = new Date(Math.max(now(), Date.parse(existing.updated_at) + 1)).toISOString();
      const wordChanged = existing.word !== trimmed;
      const nextNotes = notes?.trim() || undefined;
      const notesChanged = (existing.notes ?? undefined) !== nextNotes;
      Object.assign(
        existing,
        scheduleOf(existing),
        { status: 'active', word: trimmed, notes: nextNotes },
        wordChanged ? { phonetic: null, audio_url: null, image_url: null } : {},
        !wordChanged && notesChanged && existing.image_url !== '' ? { image_url: null } : {},
        { updated_at, sync_status: 'pending_sync' }
      );
    });
  },
  async savePronunciation(id: string, expectedWord: string, phonetic: string | null, audio_url: string | null): Promise<boolean> {
    let saved = false;
    await db.words.where('id').equals(id).modify(existing => {
      if (existing.is_deleted || existing.word !== expectedWord) return;
      if (existing.phonetic === phonetic && existing.audio_url === audio_url) return;
      const updated_at = new Date(Math.max(now(), Date.parse(existing.updated_at) + 1)).toISOString();
      Object.assign(existing, scheduleOf(existing), { status: 'active', phonetic, audio_url, updated_at, sync_status: 'pending_sync' });
      saved = true;
    });
    return saved;
  },
  async saveImage(id: string, expectedWord: string, image_url: string): Promise<boolean> {
    let saved = false;
    await db.words.where('id').equals(id).modify(existing => {
      if (existing.is_deleted || existing.word !== expectedWord) return;
      if (existing.image_url === '' || existing.image_url === image_url) return;
      const updated_at = new Date(Math.max(now(), Date.parse(existing.updated_at) + 1)).toISOString();
      Object.assign(existing, scheduleOf(existing), { status: 'active', image_url, updated_at, sync_status: 'pending_sync' });
      saved = true;
    });
    return saved;
  },
  clearImage: (id: string) => change(id, { image_url: '' }),
  deleteWord: (id: string) => change(id, { is_deleted: true }),
  undoDelete: (id: string) => change(id, { is_deleted: false }),

  getAllWords(userId: string): Promise<WordItem[]> {
    return db.words.where('user_id').equals(userId).and(w => !w.is_deleted).toArray();
  },

  getPendingSyncWords: (userId: string): Promise<WordItem[]> => pendingOf(userId).toArray(),
  countPendingSyncWords: (userId: string): Promise<number> => pendingOf(userId).count(),

  /** A word that changed again while it was going up stays pending. */
  async markWordsSynced(sent: WordItem[]): Promise<void> {
    const sentVersion = new Map(sent.map(w => [w.id, w.updated_at]));
    await db.words.where('id').anyOf([...sentVersion.keys()]).modify(word => {
      if (word.updated_at === sentVersion.get(word.id)) word.sync_status = 'synced';
    });
  },

  async getSyncMark(userId: string): Promise<number> {
    return (await db.syncMarks.get(userId))?.server_seq ?? 0;
  },

  /** Saves what came from the server together with how far this device has read. */
  async saveServerWords(userId: string, words: WordItem[], serverSeq: number): Promise<void> {
    await db.transaction('rw', db.words, db.syncMarks, async () => {
      const local = await db.words.bulkGet(words.map(w => w.id));
      // A pending word is about to go up. The server then says which version won.
      const settled = words.filter((_, i) => local[i]?.sync_status !== 'pending_sync');
      await db.words.bulkPut(settled.map(w => ({ ...w, sync_status: 'synced' as const })));
      await db.syncMarks.put({ user_id: userId, server_seq: serverSeq });
    });
  },

  async claimGuestWords(userId: string): Promise<void> {
    await db.words.where('user_id').equals(GUEST_ID).modify({ user_id: userId, sync_status: 'pending_sync' });
  },

  /** Removes an account from this device. Words that never went up stay, hidden, until it signs in here again. */
  async forgetAccount(userId: string): Promise<void> {
    await db.transaction('rw', db.words, db.syncMarks, async () => {
      await db.words.where('user_id').equals(userId).and(w => w.sync_status === 'synced').delete();
      await db.syncMarks.delete(userId);
    });
  }
};
