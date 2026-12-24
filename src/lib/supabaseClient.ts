import { createClient } from '@supabase/supabase-js';
import { checkClock } from './serverClock';

export const SESSION_KEY = 'deckly_session';
const REQUEST_LIMIT_MS = 20_000;

// Only the start of the address. The Supabase dashboard also shows it with /rest/v1/ at the end,
// and with that every sign-up and sign-in goes to a path that does not exist.
const supabaseUrl = new URL(import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co').origin;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-anon-key';

const limitedFetch: typeof fetch = async (input, init) => {
  const sentAt = Date.now();
  const response = await fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout?.(REQUEST_LIMIT_MS) });
  checkClock(response, sentAt);
  return response;
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { storageKey: SESSION_KEY },
  // Without a limit, one stalled request would hold every later sync. The sync engine tries again by itself.
  db: { timeout: REQUEST_LIMIT_MS, retry: false },
  global: { fetch: limitedFetch }
});
