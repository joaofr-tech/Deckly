import Dexie, { type Table } from 'dexie';
import type { WordItem } from '../types/word';

/** Owner of the words added while nobody is signed in on this device. */
export const GUEST_ID = 'local-guest';

export interface SyncMark {
  user_id: string;
  /** The last change of this account that this device has downloaded. */
  server_seq: number;
}

export class DecklyDB extends Dexie {
  words!: Table<WordItem, string>;
  syncMarks!: Table<SyncMark, string>;

  constructor() {
    super('DecklyDB');
    this.version(1).stores({
      words: 'id, user_id, status, is_deleted, sync_status, updated_at'
    });
    // The first version never managed to upload a word. Its words start again as guest words,
    // and go up to the account that signs in on this device.
    this.version(2)
      .stores({ syncMarks: 'user_id' })
      .upgrade(tx => tx.table('words').toCollection().modify({ user_id: GUEST_ID, sync_status: 'pending_sync' }));
  }
}

export const db = new DecklyDB();
