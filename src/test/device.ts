// One phone or computer: its own copy of the app, storage, clock and connection. Use one device at a time.
import Dexie from 'dexie';
import { IDBFactory } from 'fake-indexeddb';
import { vi } from 'vitest';
import { answer, scheduleOf, waitOf } from '../lib/schedule';
import { SERVER_URL, type Cloud } from './cloud';

class MemoryStorage {
  private items = new Map<string, string>();
  get length() { return this.items.size; }
  key(i: number) { return [...this.items.keys()][i] ?? null; }
  getItem(key: string) { return this.items.get(key) ?? null; }
  setItem(key: string, value: string) { this.items.set(key, String(value)); }
  removeItem(key: string) { this.items.delete(key); }
  clear() { this.items.clear(); }
}

export const ACCOUNT = { email: 'ana@example.com', password: 'correct horse' };

export async function createDevice(cloud: Cloud, options: { clockError?: number; serverUrl?: string } = {}) {
  const storage = new MemoryStorage();
  const disk = new IDBFactory();
  const state = { online: true, clockError: options.clockError ?? 0 };

  /** Runs code as this device, one second after the last action: every global that the app reads belongs to it. */
  const run = async <T>(fn: () => T | Promise<T>): Promise<T> => {
    cloud.clock += 1000;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(cloud.clock + state.clockError);
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('BroadcastChannel', undefined); // it would connect the devices as if they were tabs
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
      state.online ? cloud.fetch(input, init) : Promise.reject(new TypeError('Failed to fetch')));
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => state.online);
    return fn();
  };

  /** Opens the app from scratch, as after closing the tab. */
  const load = () => run(async () => {
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', options.serverUrl ?? SERVER_URL);
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_test');
    Dexie.dependencies.indexedDB = disk;
    const { supabase } = await import('../lib/supabaseClient');
    const { db } = await import('../db/decklyDb');
    const { wordsRepo } = await import('../db/wordsRepository');
    const { now } = await import('../lib/serverClock');
    const { syncEngine } = await import('../services/syncEngine');
    const { default: App } = await import('../App');
    return { supabase, db, wordsRepo, now, syncEngine, App };
  });

  let app = await load();
  let owner = 'local-guest';

  const reply = async (word: string, remembered: boolean) => {
    const item = await device.find(word);
    return run(() => app.wordsRepo.saveSchedule(item.id, answer(item, remembered, app.now(), 0)));
  };

  const device = {
    storage, disk, state, run,
    get app() { return app; },
    get owner() { return owner; },

    async reopen() {
      app.db.close();
      app = await load();
    },
    async signIn({ email, password } = ACCOUNT) {
      const { data, error } = await run(() => app.supabase.auth.signInWithPassword({ email, password }));
      if (error) throw error;
      owner = data.user.id;
      return device.sync();
    },
    sync: () => run(() => app.syncEngine.syncAll(owner)),
    add: (word: string, notes?: string) => run(() => app.wordsRepo.addWord(owner, word, notes)),
    /** The answers of Study: "Got it" and "Again". */
    gotIt: (word: string) => reply(word, true),
    again: (word: string) => reply(word, false),
    async remove(word: string) { const { id } = await device.find(word); return run(() => app.wordsRepo.deleteWord(id)); },

    async find(word: string) {
      const found = await run(() => app.db.words.filter(w => w.word === word).first());
      if (!found) throw new Error(`"${word}" is not on this device`);
      return found;
    },
    /** Each word of this device with the wait that its last answer gave: "10 min", "1 day". */
    async deck(): Promise<Record<string, string>> {
      const words = await run(() => app.db.words.filter(w => !w.is_deleted).toArray());
      return Object.fromEntries(words.map(w => {
        const schedule = scheduleOf(w);
        return [w.word, schedule.due_at === null ? 'new' : waitOf(schedule)];
      }));
    }
  };
  return device;
}

export type Device = Awaited<ReturnType<typeof createDevice>>;
