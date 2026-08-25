import Dexie, { type Table } from 'dexie';
import type { WordItem } from '../types/word';

export class DecklyDB extends Dexie {
  words!: Table<WordItem, string>;

  constructor() {
    super('DecklyDB');
    this.version(1).stores({
      words: 'id, user_id, status, is_deleted, sync_status, updated_at'
    });
  }
}

export const db = new DecklyDB();
