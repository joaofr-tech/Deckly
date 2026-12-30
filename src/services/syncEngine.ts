import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { GUEST_ID } from '../db/decklyDb';
import { wordsRepo } from '../db/wordsRepository';
import { supabase } from '../lib/supabaseClient';
import type { WordItem } from '../types/word';

/** 'signed-out': no account can receive the words, so they stay on this device. */
export type SyncState = 'synced' | 'syncing' | 'offline' | 'error' | 'signed-out';

export interface SyncResult {
  success: boolean;
  error?: string;
}

const TABLE = 'deckly_words';
const BATCH = 500;
const WAIT_AFTER_CHANGE_MS = 2000;

/** The app renews the session by this device's clock. When the clock is wrong, the server notices first, with a 401. */
async function send<T extends { status: number }>(request: () => PromiseLike<T>): Promise<T> {
  const response = await request();
  if (response.status !== 401) return response;
  await supabase.auth.refreshSession();
  return request();
}

/** Postgres classes 22 and 23: something in the word itself. 23503 is about the account, and would repeat for every word. */
const isBadWord = (code: string) => /^2[23]/.test(code) && code !== '23503';

class SyncEngine {
  private listeners = new Set<(state: SyncState) => void>();
  private state: SyncState = 'syncing';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: { userId: string; result: Promise<SyncResult> } | null = null;
  private abort = new AbortController();

  subscribe(listener: (state: SyncState) => void) {
    this.listeners.add(listener);
    listener(this.state);
    return () => { this.listeners.delete(listener); };
  }

  private setState(state: SyncState) {
    this.state = state;
    this.listeners.forEach(fn => fn(state));
  }

  private finish(state: SyncState, error?: string): SyncResult {
    this.setState(state);
    return { success: !error, error };
  }

  /** Uploads what waits on this device, then downloads what changed elsewhere. Calls during a sync share it. */
  async syncAll(userId: string): Promise<SyncResult> {
    while (this.running && this.running.userId !== userId) await this.running.result;
    this.running ??= { userId, result: this.sync(userId).finally(() => { this.running = null; }) };
    return this.running.result;
  }

  /** Coming back to the app: a request sent before the phone slept may never answer, so this does not wait for it. */
  async restart(userId: string): Promise<SyncResult> {
    this.abort.abort();
    await this.running?.result;
    return this.syncAll(userId);
  }

  triggerDebouncedSync(userId: string) {
    if (userId === GUEST_ID) return;
    this.unschedule();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.syncAll(userId);
    }, WAIT_AFTER_CHANGE_MS);
  }

  /** Leaving the app: a scheduled sync goes now. */
  flush(userId: string) {
    if (this.unschedule()) this.syncAll(userId);
  }

  /** Signing out: drops the scheduled sync and waits for the one in progress. */
  async stop() {
    this.unschedule();
    await this.running?.result;
    this.state = 'syncing';
  }

  private unschedule(): boolean {
    if (this.timer === null) return false;
    clearTimeout(this.timer);
    this.timer = null;
    return true;
  }

  private async sync(userId: string): Promise<SyncResult> {
    const { signal } = (this.abort = new AbortController());
    try {
      if (!navigator.onLine) return this.finish('offline', 'Offline');

      const { data: { session }, error } = await supabase.auth.getSession();
      if (error && isAuthRetryableFetchError(error)) throw error;
      if (session?.user.id !== userId) return this.finish('signed-out', 'Signed out');

      await wordsRepo.claimGuestWords(userId);
      const refused = new Map<string, WordItem>();
      let waiting = await wordsRepo.getPendingSyncWords(userId);
      if (waiting.length > 0 || this.state !== 'synced') this.setState('syncing');
      do {
        for (const word of await this.push(waiting, signal)) refused.set(word.id, word);
        await this.pull(userId, signal);
        // Words that changed during this sync go now, not at the next one.
        waiting = (await wordsRepo.getPendingSyncWords(userId)).filter(w => !refused.has(w.id));
      } while (waiting.length > 0);

      if (refused.size > 0) throw new Error(`The server refused ${[...refused.values()].map(w => `"${w.word}"`).join(', ')}`);
      return this.finish('synced');
    } catch (err: any) {
      if (signal.aborted) return { success: false, error: 'Started over' };
      console.error('Sync failed:', err);
      return this.finish(navigator.onLine ? 'error' : 'offline', err?.message || 'Sync failed');
    }
  }

  /** Returns the words that the server refused. A refused batch goes again in halves, so one bad word does not hold the others. */
  private async push(words: WordItem[], signal: AbortSignal): Promise<WordItem[]> {
    if (words.length === 0) return [];
    if (words.length <= BATCH) {
      const rows = words.map(({ sync_status, ...word }) => ({
        ...word,
        notes: word.notes ?? null,
        phonetic: word.phonetic ?? null,
        audio_url: word.audio_url ?? null,
        image_url: word.image_url ?? null,
      }));
      const { error } = await send(() => supabase.from(TABLE).upsert(rows).abortSignal(signal));
      if (!error) {
        await wordsRepo.markWordsSynced(words);
        return [];
      }
      if (!isBadWord(error.code)) throw error;
      if (words.length === 1) return words;
    }
    const half = Math.ceil(words.length / 2);
    return [...await this.push(words.slice(0, half), signal), ...await this.push(words.slice(half), signal)];
  }

  private async pull(userId: string, signal: AbortSignal): Promise<void> {
    let mark = await wordsRepo.getSyncMark(userId);
    for (;;) {
      const { data, error } = await send(() =>
        supabase.from(TABLE).select('*').eq('user_id', userId).gt('server_seq', mark).order('server_seq').limit(BATCH).abortSignal(signal)
      );
      if (error) throw error;
      if (data.length === 0) return;
      this.setState('syncing');
      mark = data[data.length - 1].server_seq;
      await wordsRepo.saveServerWords(userId, data.map(({ server_seq, ...word }) => word as WordItem), mark);
    }
  }
}

export const syncEngine = new SyncEngine();
