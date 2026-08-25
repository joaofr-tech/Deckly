# Deckly PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Deckly, an offline-first Progressive Web App (PWA) flashcard app with two-way Supabase synchronization, Dexie.js local storage, Framer Motion vertical card gestures (Swipe Up = Learn, Swipe Down = Learn Later), and rapid desktop keyboard word entry.

**Architecture:** The client uses a Local-First architecture where all UI actions read/write immediately to IndexedDB via Dexie.js. A background SyncEngine handles two-way optimistic sync with Supabase PostgreSQL and Auth. Framer Motion powers physics-based vertical swipe gestures on mobile and keyboard/button controls on desktop. Vite PWA enables 100% offline app loading.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Dexie.js, @supabase/supabase-js, vite-plugin-pwa, Lucide React, Vitest, @testing-library/react, fake-indexeddb.

**Spec:** [`docs/superpowers/specs/2026-08-25-deckly-design.md`](file:///C:/Users/João/docs/projects/Deckly/docs/superpowers/specs/2026-08-25-deckly-design.md)

## Global Constraints
* Every word mutation must write locally to Dexie first with `sync_status: 'pending_sync'` and 0ms UI delay.
* IDs must be generated client-side with `crypto.randomUUID()`.
* Swipe Up moves a word to `'mastered'` status; Swipe Down keeps it in `'active'` status and reshuffles it back into the deck.
* The PWA must be fully functional offline when disconnected from the network.

---

### Task 1: Project Scaffolding, Tooling & PWA Setup

**Files:**
- Create: `package.json`
- Create: `vite.config.ts`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `tailwind.config.js`
- Create: `postcss.config.js`
- Create: `index.html`
- Create: `src/index.css`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/test/setup.ts`
- Test: `src/App.test.tsx`

**Interfaces:**
- Produces: Base running Vite + React + Tailwind + PWA app with configured test environment (Vitest + JSDOM).

- [ ] **Step 1: Write test verifying App component mounts**

```tsx
// src/App.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from './App';

describe('App', () => {
  it('renders Deckly header', () => {
    render(<App />);
    expect(screen.getByText(/Deckly/i)).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL (missing dependencies or files)

- [ ] **Step 3: Create package.json, configs, and minimal implementation**

`package.json`:
```json
{
  "name": "deckly",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
  "dependencies": {
    "@supabase/supabase-js": "^2.49.1",
    "clsx": "^2.1.1",
    "dexie": "^4.0.11",
    "dexie-react-hooks": "^1.1.7",
    "framer-motion": "^12.4.7",
    "lucide-react": "^1.16.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "tailwind-merge": "^3.0.2"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.2.0",
    "@types/react": "^19.0.10",
    "@types/react-dom": "^19.0.4",
    "@vitejs/plugin-react": "^4.3.4",
    "autoprefixer": "^10.4.20",
    "fake-indexeddb": "^6.0.0",
    "jsdom": "^26.0.0",
    "postcss": "^8.5.3",
    "tailwindcss": "^3.4.17",
    "typescript": "~5.7.2",
    "vite": "^6.2.0",
    "vite-plugin-pwa": "^0.21.1",
    "vitest": "^3.0.7"
  }
}
```

`vite.config.ts`:
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'Deckly - English Vocabulary Deck',
        short_name: 'Deckly',
        description: 'Offline-first vocabulary flashcards with gesture review and cloud sync',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts'
  }
});
```

`src/test/setup.ts`:
```ts
import '@testing-library/jest-dom';
import 'fake-indexeddb/auto';
```

`src/App.tsx`:
```tsx
import React from 'react';

export default function App() {
  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-center p-4">
      <h1 className="text-3xl font-bold tracking-tight">Deckly</h1>
      <p className="text-slate-400 mt-2">Offline Flashcard Learning</p>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm install; npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "chore: scaffold project with React, Vite, Tailwind, and PWA config"
```

---

### Task 2: Data Types & Dexie Local Database Layer

**Files:**
- Create: `src/types/word.ts`
- Create: `src/db/decklyDb.ts`
- Create: `src/db/wordsRepository.ts`
- Test: `src/db/__tests__/wordsRepository.test.ts`

**Interfaces:**
- Produces: `WordItem`, `DecklyDB` class, `wordsRepo` with CRUD methods (`addWord`, `getWords`, `updateWordStatus`, `deleteWord`, `getPendingSyncWords`, `markWordsSynced`, `upsertRemoteWords`).

- [ ] **Step 1: Write failing tests for wordsRepository**

```ts
// src/db/__tests__/wordsRepository.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../decklyDb';
import { wordsRepo } from '../wordsRepository';

describe('wordsRepository', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('adds a word with pending_sync status and client UUID', async () => {
    const item = await wordsRepo.addWord('test-user', 'serendipity', 'found by chance');
    expect(item.id).toBeDefined();
    expect(item.word).toBe('serendipity');
    expect(item.notes).toBe('found by chance');
    expect(item.status).toBe('active');
    expect(item.sync_status).toBe('pending_sync');
    expect(item.is_deleted).toBe(false);

    const saved = await db.words.get(item.id);
    expect(saved?.word).toBe('serendipity');
  });

  it('updates word status to mastered', async () => {
    const item = await wordsRepo.addWord('test-user', 'ephemeral');
    await wordsRepo.markMastered(item.id);

    const updated = await db.words.get(item.id);
    expect(updated?.status).toBe('mastered');
    expect(updated?.sync_status).toBe('pending_sync');
  });

  it('re-queues word (keeps active)', async () => {
    const item = await wordsRepo.addWord('test-user', 'resilience');
    await wordsRepo.requeueWord(item.id);

    const updated = await db.words.get(item.id);
    expect(updated?.status).toBe('active');
  });

  it('soft deletes a word', async () => {
    const item = await wordsRepo.addWord('test-user', 'obsolete');
    await wordsRepo.deleteWord(item.id);

    const updated = await db.words.get(item.id);
    expect(updated?.is_deleted).toBe(true);
    expect(updated?.sync_status).toBe('pending_sync');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/db/__tests__/wordsRepository.test.ts`
Expected: FAIL (modules not found)

- [ ] **Step 3: Implement Types, Dexie DB, and wordsRepository**

`src/types/word.ts`:
```ts
export type WordStatus = 'active' | 'mastered';
export type SyncStatus = 'synced' | 'pending_sync';

export interface WordItem {
  id: string;
  user_id: string;
  word: string;
  notes?: string;
  status: WordStatus;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
  sync_status?: SyncStatus;
}
```

`src/db/decklyDb.ts`:
```ts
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
```

`src/db/wordsRepository.ts`:
```ts
import { db } from './decklyDb';
import type { WordItem, WordStatus } from '../types/word';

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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/db/__tests__/wordsRepository.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/types/word.ts src/db/decklyDb.ts src/db/wordsRepository.ts src/db/__tests__/wordsRepository.test.ts
git commit -m "feat: implement Dexie database and wordsRepository with full CRUD"
```

---

### Task 3: Supabase Client, Database Schema & Sync Engine

**Files:**
- Create: `supabase/schema.sql`
- Create: `src/lib/supabaseClient.ts`
- Create: `src/services/syncEngine.ts`
- Test: `src/services/__tests__/syncEngine.test.ts`

**Interfaces:**
- Consumes: `wordsRepo` from Task 2.
- Produces: `supabase` client, `syncEngine.syncAll()`, `syncEngine.startAutoSync()`, and `syncEngine.stopAutoSync()`.

- [ ] **Step 1: Write SQL schema for Supabase**

`supabase/schema.sql`:
```sql
-- Create table for words
create table if not exists public.words (
  id uuid primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  word text not null,
  notes text,
  status text not null check (status in ('active', 'mastered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_deleted boolean not null default false
);

-- Enable RLS
alter table public.words enable row level security;

-- Policies
create policy "Users can read their own words" on public.words
  for select using (auth.uid() = user_id);

create policy "Users can insert their own words" on public.words
  for insert with check (auth.uid() = user_id);

create policy "Users can update their own words" on public.words
  for update using (auth.uid() = user_id);

create policy "Users can delete their own words" on public.words
  for delete using (auth.uid() = user_id);

-- Index for sync queries
create index if not exists idx_words_user_updated on public.words(user_id, updated_at);
```

- [ ] **Step 2: Write failing test for SyncEngine**

```ts
// src/services/__tests__/syncEngine.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncEngine } from '../syncEngine';
import { wordsRepo } from '../../db/wordsRepository';
import { db } from '../../db/decklyDb';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({
      upsert: vi.fn().mockResolvedValue({ error: null }),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          gt: vi.fn().mockResolvedValue({
            data: [],
            error: null
          })
        }))
      }))
    }))
  }
}));

describe('syncEngine', () => {
  beforeEach(async () => {
    await db.words.clear();
    localStorage.clear();
  });

  it('pushes pending local words to Supabase and marks them synced', async () => {
    const word = await wordsRepo.addWord('test-user-id', 'ephemeral', 'short lived');
    expect(word.sync_status).toBe('pending_sync');

    const result = await syncEngine.syncAll('test-user-id');
    expect(result.success).toBe(true);

    const updated = await db.words.get(word.id);
    expect(updated?.sync_status).toBe('synced');
  });
});
```

- [ ] **Step 3: Implement Supabase client and SyncEngine**

`src/lib/supabaseClient.ts`:
```ts
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
```

`src/services/syncEngine.ts`:
```ts
import { supabase } from '../lib/supabaseClient';
import { wordsRepo } from '../db/wordsRepository';
import type { WordItem } from '../types/word';

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error';

class SyncEngine {
  private lastSyncKey = 'deckly_last_synced_at';
  private syncTimeout: NodeJS.Timeout | null = null;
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/services/__tests__/syncEngine.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add supabase/schema.sql src/lib/supabaseClient.ts src/services/syncEngine.ts src/services/__tests__/syncEngine.test.ts
git commit -m "feat: implement Supabase client, SQL schema, and two-way sync engine"
```

---

### Task 4: Auth State & Application Header (Sync Status Pill & Tabs)

**Files:**
- Create: `src/context/AuthContext.tsx`
- Create: `src/components/AuthModal.tsx`
- Create: `src/components/Header.tsx`
- Test: `src/components/__tests__/Header.test.tsx`

**Interfaces:**
- Consumes: `supabase`, `syncEngine`.
- Produces: `AuthProvider`, `useAuth()` hook, `Header` component with active tab navigation and sync pill (`🟢 Synced`, `🟡 Offline (X)`, `🔄 Syncing...`).

- [ ] **Step 1: Write failing test for Header**

```tsx
// src/components/__tests__/Header.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Header from '../Header';

describe('Header', () => {
  it('renders tab buttons and triggers onTabChange', () => {
    const onTabChange = vi.fn();
    render(
      <Header
        activeTab="study"
        onTabChange={onTabChange}
        syncState="synced"
        pendingCount={0}
        userEmail="test@example.com"
        onLogout={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    expect(screen.getByText('Deckly')).toBeDefined();
    expect(screen.getByText('Study')).toBeDefined();
    expect(screen.getByText('Add Words')).toBeDefined();
    expect(screen.getByText(/Synced/i)).toBeDefined();

    fireEvent.click(screen.getByText('Add Words'));
    expect(onTabChange).toHaveBeenCalledWith('add');
  });

  it('displays offline pending count when offline', () => {
    render(
      <Header
        activeTab="study"
        onTabChange={vi.fn()}
        syncState="offline"
        pendingCount={3}
        userEmail={null}
        onLogout={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    expect(screen.getByText(/Offline \(3\)/i)).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/components/__tests__/Header.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement AuthContext, AuthModal, and Header**

`src/context/AuthContext.tsx`:
```tsx
import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { wordsRepo } from '../db/wordsRepository';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (email: string, pass: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, pass: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, pass: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
    return { error: error ? new Error(error.message) : null };
  };

  const signUp = async (email: string, pass: string) => {
    const { error } = await supabase.auth.signUp({ email, password: pass });
    return { error: error ? new Error(error.message) : null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    await wordsRepo.clearUserStore();
    localStorage.removeItem('deckly_last_synced_at');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
```

`src/components/Header.tsx`:
```tsx
import React from 'react';
import { Sparkles, PlusCircle, CheckCircle2, RefreshCw, WifiOff, CloudCheck, LogOut, User as UserIcon } from 'lucide-react';
import type { SyncState } from '../services/syncEngine';

export type TabType = 'study' | 'add' | 'mastered';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  syncState: SyncState;
  pendingCount: number;
  userEmail?: string | null;
  onLogout: () => void;
  onOpenAuth: () => void;
  onManualSync?: () => void;
}

export default function Header({
  activeTab,
  onTabChange,
  syncState,
  pendingCount,
  userEmail,
  onLogout,
  onOpenAuth,
  onManualSync
}: HeaderProps) {
  return (
    <header className="w-full max-w-2xl mx-auto px-4 py-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/20">
            D
          </div>
          <span className="font-extrabold text-xl tracking-tight text-white">Deckly</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onManualSync}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 border border-slate-700 text-slate-300 transition-colors hover:border-slate-600"
            title="Sync status"
          >
            {syncState === 'synced' && (
              <>
                <CloudCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Synced</span>
              </>
            )}
            {syncState === 'syncing' && (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />
                <span className="text-blue-400">Syncing...</span>
              </>
            )}
            {(syncState === 'offline' || syncState === 'error') && (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-400">
                  {pendingCount > 0 ? `Offline (${pendingCount})` : 'Offline'}
                </span>
              </>
            )}
          </button>

          {userEmail ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 hidden sm:inline max-w-[120px] truncate">{userEmail}</span>
              <button
                onClick={onLogout}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-rose-400 hover:bg-slate-700 transition"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="flex items-center gap-1 text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-medium transition"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <nav className="flex items-center justify-center p-1 bg-slate-800/80 backdrop-blur rounded-xl border border-slate-700/60">
        <button
          onClick={() => onTabChange('study')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'study'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Study
        </button>
        <button
          onClick={() => onTabChange('add')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'add'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <PlusCircle className="w-3.5 h-3.5" />
          Add Words
        </button>
        <button
          onClick={() => onTabChange('mastered')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'mastered'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Mastered
        </button>
      </nav>
    </header>
  );
}
```

`src/components/AuthModal.tsx`:
```tsx
import React, { useState } from 'react';
import { X, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { signIn, signUp } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = isSignUp ? await signUp(email, password) : await signIn(email, password);
      if (res.error) {
        setErrorMsg(res.error.message);
      } else {
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white mb-1">
          {isSignUp ? 'Create Deckly Account' : 'Welcome Back'}
        </h2>
        <p className="text-xs text-slate-400 mb-6">
          Sync your words across your computer and phone seamlessly.
        </p>

        {errorMsg && (
          <div className="mb-4 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold rounded-lg text-sm transition shadow-lg shadow-indigo-600/30"
          >
            {loading ? 'Please wait...' : isSignUp ? 'Sign Up' : 'Sign In'}
          </button>
        </form>

        <div className="mt-4 text-center">
          <button
            onClick={() => {
              setIsSignUp(!isSignUp);
              setErrorMsg(null);
            }}
            className="text-xs text-indigo-400 hover:underline"
          >
            {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/components/__tests__/Header.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/context/AuthContext.tsx src/components/Header.tsx src/components/AuthModal.tsx src/components/__tests__/Header.test.tsx
git commit -m "feat: implement AuthContext, AuthModal, and Header navigation"
```

---

### Task 5: Rapid Word Entry Screen (Desktop Series Watching Flow)

**Files:**
- Create: `src/components/AddWordForm.tsx`
- Test: `src/components/__tests__/AddWordForm.test.tsx`

**Interfaces:**
- Consumes: `wordsRepo`, `syncEngine`, `useAuth()`.
- Produces: `AddWordForm` component with keyboard shortcuts (`Enter` saves & keeps focus, `Esc` clears, `Tab` focuses note) and recently added words drawer.

- [ ] **Step 1: Write failing test for AddWordForm**

```tsx
// src/components/__tests__/AddWordForm.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import AddWordForm from '../AddWordForm';
import { db } from '../../db/decklyDb';

describe('AddWordForm', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('adds a word on Enter and clears input while keeping focus', async () => {
    render(<AddWordForm userId="user-123" onWordAdded={vi.fn()} />);

    const input = screen.getByPlaceholderText(/type english word/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'quarantine' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    await waitFor(async () => {
      const words = await db.words.toArray();
      expect(words.length).toBe(1);
      expect(words[0].word).toBe('quarantine');
    });

    expect(input.value).toBe('');
  });

  it('clears input on Escape key', () => {
    render(<AddWordForm userId="user-123" onWordAdded={vi.fn()} />);
    const input = screen.getByPlaceholderText(/type english word/i) as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'draft text' } });
    expect(input.value).toBe('draft text');

    fireEvent.keyDown(input, { key: 'Escape', code: 'Escape' });
    expect(input.value).toBe('');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/components/__tests__/AddWordForm.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement AddWordForm**

`src/components/AddWordForm.tsx`:
```tsx
import React, { useState, useRef, useEffect } from 'react';
import { Plus, Check, ArrowRight, CornerDownLeft, Sparkles } from 'lucide-react';
import { wordsRepo } from '../db/wordsRepository';
import { syncEngine } from '../services/syncEngine';
import type { WordItem } from '../types/word';

interface AddWordFormProps {
  userId: string;
  onWordAdded?: (word: WordItem) => void;
}

export default function AddWordForm({ userId, onWordAdded }: AddWordFormProps) {
  const [word, setWord] = useState('');
  const [notes, setNotes] = useState('');
  const [recentWords, setRecentWords] = useState<WordItem[]>([]);
  const [justAdded, setJustAdded] = useState(false);
  const wordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    wordInputRef.current?.focus();
  }, []);

  const handleSave = async () => {
    if (!word.trim()) return;

    const saved = await wordsRepo.addWord(userId, word.trim(), notes.trim());
    setRecentWords(prev => [saved, ...prev.slice(0, 7)]);
    setWord('');
    setNotes('');
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);

    syncEngine.triggerDebouncedSync(userId);
    if (onWordAdded) onWordAdded(saved);
    wordInputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setWord('');
      setNotes('');
    }
  };

  return (
    <div className="w-full max-w-md mx-auto px-4 py-6 flex flex-col gap-6">
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl backdrop-blur">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-bold text-white">Quick Add</h2>
          </div>
          <span className="text-[10px] text-slate-400 bg-slate-900 px-2 py-1 rounded border border-slate-700">
            Series Mode
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              English Word or Phrase
            </label>
            <div className="relative">
              <input
                ref={wordInputRef}
                type="text"
                value={word}
                onChange={e => setWord(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type English word..."
                className="w-full px-4 py-3 bg-slate-900 border border-slate-700 rounded-xl text-white font-medium placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-base transition"
              />
              <div className="absolute right-3 top-3.5 flex items-center gap-1 text-[11px] text-slate-500">
                <CornerDownLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Enter</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Optional Note / Context (e.g. Severance S2E4)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Context / definition (optional)..."
              className="w-full px-3.5 py-2 bg-slate-900/70 border border-slate-700/80 rounded-lg text-slate-300 text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-500">
              Press <kbd className="px-1 py-0.5 bg-slate-900 rounded border border-slate-700 text-slate-400">Esc</kbd> to clear
            </span>
            <button
              type="button"
              onClick={handleSave}
              disabled={!word.trim()}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:hover:bg-indigo-600'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4" /> Added!
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> Add to Deck
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Recent Words Section */}
      {recentWords.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-1">
            Added this session ({recentWords.length})
          </h3>
          <div className="flex flex-col gap-1.5">
            {recentWords.map(item => (
              <div
                key={item.id}
                className="flex items-center justify-between px-3.5 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl"
              >
                <div>
                  <span className="text-sm font-semibold text-white">{item.word}</span>
                  {item.notes && (
                    <span className="text-xs text-slate-400 ml-2">"{item.notes}"</span>
                  )}
                </div>
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                  Active in Deck
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/components/__tests__/AddWordForm.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/AddWordForm.tsx src/components/__tests__/AddWordForm.test.tsx
git commit -m "feat: implement rapid keyboard word entry component"
```

---

### Task 6: Review & Swipeable Card Deck (Mobile Gestures + Desktop Shortcuts)

**Files:**
- Create: `src/components/SwipeCard.tsx`
- Create: `src/components/StudyDeck.tsx`
- Test: `src/components/__tests__/StudyDeck.test.tsx`

**Interfaces:**
- Consumes: `wordsRepo`, `syncEngine`, Framer Motion.
- Produces: `StudyDeck` component featuring vertical gestures (Swipe Up = Mastered, Swipe Down = Learn Later), desktop action buttons, `ArrowUp`/`ArrowDown` keyboard shortcuts, and empty deck state.

- [ ] **Step 1: Write failing test for StudyDeck**

```tsx
// src/components/__tests__/StudyDeck.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import StudyDeck from '../StudyDeck';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

describe('StudyDeck', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('renders active word on card', async () => {
    await wordsRepo.addWord('user-1', 'serendipity', 'happy accident');

    render(<StudyDeck userId="user-1" onNavigateToAdd={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('serendipity')).toBeDefined();
      expect(screen.getByText(/happy accident/i)).toBeDefined();
    });
  });

  it('marks word as mastered when Learn button is clicked', async () => {
    const item = await wordsRepo.addWord('user-1', 'ephemeral');

    render(<StudyDeck userId="user-1" onNavigateToAdd={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('ephemeral')).toBeDefined();
    });

    const learnBtn = screen.getByRole('button', { name: /learn/i });
    fireEvent.click(learnBtn);

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.status).toBe('mastered');
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/components/__tests__/StudyDeck.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement SwipeCard and StudyDeck**

`src/components/SwipeCard.tsx`:
```tsx
import React, { useState } from 'react';
import { motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { ArrowUp, ArrowDown, Check, Clock } from 'lucide-react';
import type { WordItem } from '../types/word';

interface SwipeCardProps {
  card: WordItem;
  onSwipeUp: () => void;
  onSwipeDown: () => void;
}

export default function SwipeCard({ card, onSwipeUp, onSwipeDown }: SwipeCardProps) {
  const [exitDirection, setExitDirection] = useState<'up' | 'down' | null>(null);
  const y = useMotionValue(0);

  // Opacity transforms for badges based on vertical drag
  const masteredOpacity = useTransform(y, [0, -80], [0, 1]);
  const laterOpacity = useTransform(y, [0, 80], [0, 1]);
  const cardScale = useTransform(y, [-150, 0, 150], [0.95, 1, 0.95]);

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const offsetThreshold = 100;
    const velocityThreshold = 400;

    if (info.offset.y < -offsetThreshold || info.velocity.y < -velocityThreshold) {
      setExitDirection('up');
      onSwipeUp();
    } else if (info.offset.y > offsetThreshold || info.velocity.y > velocityThreshold) {
      setExitDirection('down');
      onSwipeDown();
    }
  };

  return (
    <div className="relative w-full max-w-sm aspect-[3/4] max-h-[440px] select-none touch-none">
      <motion.div
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.8}
        onDragEnd={handleDragEnd}
        style={{ y, scale: cardScale }}
        animate={
          exitDirection === 'up'
            ? { y: -600, opacity: 0 }
            : exitDirection === 'down'
            ? { y: 600, opacity: 0 }
            : { y: 0, opacity: 1 }
        }
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
        className="w-full h-full bg-gradient-to-b from-slate-800 to-slate-900 border-2 border-slate-700/80 rounded-3xl p-8 shadow-2xl flex flex-col justify-between items-center text-center cursor-grab active:cursor-grabbing relative overflow-hidden"
      >
        {/* Swipe Up Badge (Mastered) */}
        <motion.div
          style={{ opacity: masteredOpacity }}
          className="absolute top-6 left-1/2 -translate-x-1/2 bg-emerald-500/20 border border-emerald-400 text-emerald-300 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-lg pointer-events-none"
        >
          <Check className="w-4 h-4" /> LEARNED / MASTER
        </motion.div>

        {/* Swipe Down Badge (Learn Later) */}
        <motion.div
          style={{ opacity: laterOpacity }}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-amber-500/20 border border-amber-400 text-amber-300 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-lg pointer-events-none"
        >
          <Clock className="w-4 h-4" /> LEARN LATER
        </motion.div>

        <div className="w-full flex justify-end">
          <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">
            Deckly Card
          </span>
        </div>

        {/* Word and Notes */}
        <div className="flex flex-col items-center gap-3 my-auto">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight break-words max-w-full">
            {card.word}
          </h2>
          {card.notes && (
            <p className="text-sm sm:text-base text-slate-400 italic max-w-xs">
              "{card.notes}"
            </p>
          )}
        </div>

        {/* Micro gesture hints */}
        <div className="flex items-center justify-between w-full text-[11px] text-slate-500 font-medium">
          <span className="flex items-center gap-1">
            <ArrowUp className="w-3 h-3 text-emerald-400" /> Swipe up to learn
          </span>
          <span className="flex items-center gap-1">
            <ArrowDown className="w-3 h-3 text-amber-400" /> Swipe down later
          </span>
        </div>
      </motion.div>
    </div>
  );
}
```

`src/components/StudyDeck.tsx`:
```tsx
import React, { useState, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUp, ArrowDown, Sparkles, Plus, Trophy } from 'lucide-react';
import { db } from '../db/decklyDb';
import { wordsRepo } from '../db/wordsRepository';
import { syncEngine } from '../services/syncEngine';
import SwipeCard from './SwipeCard';
import type { WordItem } from '../types/word';

interface StudyDeckProps {
  userId: string;
  onNavigateToAdd: () => void;
}

export default function StudyDeck({ userId, onNavigateToAdd }: StudyDeckProps) {
  const activeWords = useLiveQuery(
    () => db.words.where('status').equals('active').and(w => !w.is_deleted).toArray(),
    []
  );

  const [currentCard, setCurrentCard] = useState<WordItem | null>(null);

  const pickRandomCard = useCallback((words: WordItem[], excludeId?: string) => {
    if (!words || words.length === 0) {
      setCurrentCard(null);
      return;
    }
    const candidates = words.length > 1 && excludeId ? words.filter(w => w.id !== excludeId) : words;
    const randomIndex = Math.floor(Math.random() * candidates.length);
    setCurrentCard(candidates[randomIndex]);
  }, []);

  useEffect(() => {
    if (activeWords && activeWords.length > 0 && !currentCard) {
      pickRandomCard(activeWords);
    }
  }, [activeWords, currentCard, pickRandomCard]);

  const handleLearn = async () => {
    if (!currentCard) return;
    const wordId = currentCard.id;
    await wordsRepo.markMastered(wordId);
    syncEngine.triggerDebouncedSync(userId);

    const remaining = activeWords?.filter(w => w.id !== wordId) || [];
    pickRandomCard(remaining);
  };

  const handleLearnLater = async () => {
    if (!currentCard) return;
    const wordId = currentCard.id;
    await wordsRepo.requeueWord(wordId);
    syncEngine.triggerDebouncedSync(userId);

    pickRandomCard(activeWords || [], wordId);
  };

  // Keyboard Shortcuts (ArrowUp / ArrowDown)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleLearn();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleLearnLater();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentCard, activeWords]);

  if (!activeWords || activeWords.length === 0) {
    return (
      <div className="w-full max-w-sm mx-auto px-4 py-16 flex flex-col items-center text-center gap-4">
        <div className="w-16 h-16 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white">All Caught Up!</h2>
        <p className="text-xs text-slate-400 max-w-xs">
          Your active deck is empty. Add new English words from your computer or phone to start studying.
        </p>
        <button
          onClick={onNavigateToAdd}
          className="mt-2 flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition shadow-lg shadow-indigo-600/30"
        >
          <Plus className="w-4 h-4" /> Add New Words
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto px-4 py-4 flex flex-col items-center justify-center gap-6">
      <div className="flex items-center justify-between w-full max-w-sm px-2">
        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          Active Cards: {activeWords.length}
        </span>
      </div>

      {currentCard && (
        <SwipeCard
          key={currentCard.id}
          card={currentCard}
          onSwipeUp={handleLearn}
          onSwipeDown={handleLearnLater}
        />
      )}

      {/* Desktop Action Buttons */}
      <div className="flex items-center justify-center gap-4 w-full max-w-sm">
        <button
          onClick={handleLearnLater}
          className="flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-2xl text-xs font-bold transition shadow-lg"
          title="Learn Later (ArrowDown)"
        >
          <ArrowDown className="w-4 h-4 text-amber-400" />
          <span>Learn Later</span>
        </button>

        <button
          onClick={handleLearn}
          className="flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs font-bold transition shadow-lg shadow-emerald-600/20"
          title="Learn / Master (ArrowUp)"
        >
          <ArrowUp className="w-4 h-4 text-white" />
          <span>Learn</span>
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/components/__tests__/StudyDeck.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/SwipeCard.tsx src/components/StudyDeck.tsx src/components/__tests__/StudyDeck.test.tsx
git commit -m "feat: implement swipeable review deck with Framer Motion and keyboard shortcuts"
```

---

### Task 7: Mastered Words & Deck Manager View

**Files:**
- Create: `src/components/DeckManager.tsx`
- Test: `src/components/__tests__/DeckManager.test.tsx`

**Interfaces:**
- Consumes: `wordsRepo`, `syncEngine`, Dexie reactive query.
- Produces: `DeckManager` component with Active vs Mastered tabs, search bar, unarchive/restore action, and word deletion.

- [ ] **Step 1: Write failing test for DeckManager**

```tsx
// src/components/__tests__/DeckManager.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import DeckManager from '../DeckManager';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

describe('DeckManager', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('renders mastered words and allows restoring back to deck', async () => {
    const item = await wordsRepo.addWord('user-1', 'serendipity');
    await wordsRepo.markMastered(item.id);

    render(<DeckManager userId="user-1" />);

    await waitFor(() => {
      expect(screen.getByText('serendipity')).toBeDefined();
    });

    const restoreBtn = screen.getByTitle(/restore to deck/i);
    fireEvent.click(restoreBtn);

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.status).toBe('active');
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test src/components/__tests__/DeckManager.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement DeckManager**

`src/components/DeckManager.tsx`:
```tsx
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, RotateCcw, Trash2, CheckCircle2, BookOpen } from 'lucide-react';
import { db } from '../db/decklyDb';
import { wordsRepo } from '../db/wordsRepository';
import { syncEngine } from '../services/syncEngine';

interface DeckManagerProps {
  userId: string;
}

export default function DeckManager({ userId }: DeckManagerProps) {
  const [subTab, setSubTab] = useState<'mastered' | 'active'>('mastered');
  const [search, setSearch] = useState('');

  const words = useLiveQuery(
    () => db.words.where('status').equals(subTab).and(w => !w.is_deleted).toArray(),
    [subTab]
  );

  const filteredWords = words?.filter(w =>
    w.word.toLowerCase().includes(search.toLowerCase()) ||
    (w.notes && w.notes.toLowerCase().includes(search.toLowerCase()))
  );

  const handleRestore = async (id: string) => {
    await wordsRepo.restoreToDeck(id);
    syncEngine.triggerDebouncedSync(userId);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Delete this word?')) {
      await wordsRepo.deleteWord(id);
      syncEngine.triggerDebouncedSync(userId);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
      {/* Sub Tabs */}
      <div className="flex items-center gap-2 p-1 bg-slate-800/80 rounded-xl border border-slate-700/60">
        <button
          onClick={() => setSubTab('mastered')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition ${
            subTab === 'mastered' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Mastered ({words?.length ?? 0})
        </button>
        <button
          onClick={() => setSubTab('active')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition ${
            subTab === 'active' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Active Deck
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={`Search ${subTab} words...`}
          className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />
      </div>

      {/* Words List */}
      <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto pr-1">
        {filteredWords && filteredWords.length > 0 ? (
          filteredWords.map(item => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3.5 bg-slate-800/70 border border-slate-700/60 rounded-xl"
            >
              <div className="flex flex-col">
                <span className="text-sm font-bold text-white">{item.word}</span>
                {item.notes && (
                  <span className="text-xs text-slate-400 italic mt-0.5">"{item.notes}"</span>
                )}
                <span className="text-[10px] text-slate-500 mt-1">
                  Added {new Date(item.created_at).toLocaleDateString()}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {subTab === 'mastered' && (
                  <button
                    onClick={() => handleRestore(item.id)}
                    title="Restore to Deck"
                    className="p-2 rounded-lg bg-slate-700 hover:bg-indigo-600 text-slate-300 hover:text-white transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={() => handleDelete(item.id)}
                  title="Delete Word"
                  className="p-2 rounded-lg bg-slate-700 hover:bg-rose-600 text-slate-300 hover:text-white transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-10 text-xs text-slate-500">
            No words found.
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test src/components/__tests__/DeckManager.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/DeckManager.tsx src/components/__tests__/DeckManager.test.tsx
git commit -m "feat: implement DeckManager view with search and restore capabilities"
```

---

### Task 8: Top-Level Integration, PWA Assets, Offline Verification & Build

**Files:**
- Modify: `src/App.tsx`
- Modify: `index.html`
- Create: `public/pwa-192x192.png`
- Create: `public/pwa-512x512.png`
- Test: `src/__tests__/Integration.test.tsx`

**Interfaces:**
- Consumes: All components from Tasks 1-7.
- Produces: Complete, production-ready PWA build and integrated test suite.

- [ ] **Step 1: Write integration test**

```tsx
// src/__tests__/Integration.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import App from '../App';
import { db } from '../db/decklyDb';

describe('Deckly Integration', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('allows adding a word and seeing it in the study deck', async () => {
    render(<App />);

    // Navigate to Add Words tab
    fireEvent.click(screen.getByText('Add Words'));

    const input = screen.getByPlaceholderText(/type english word/i);
    fireEvent.change(input, { target: { value: 'wanderlust' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Navigate to Study tab
    fireEvent.click(screen.getByText('Study'));

    await waitFor(() => {
      expect(screen.getByText('wanderlust')).toBeDefined();
    });
  });
});
```

- [ ] **Step 2: Connect App.tsx with all tabs and sync lifecycle**

`src/App.tsx`:
```tsx
import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header, { type TabType } from './components/Header';
import StudyDeck from './components/StudyDeck';
import AddWordForm from './components/AddWordForm';
import DeckManager from './components/DeckManager';
import AuthModal from './components/AuthModal';
import { syncEngine, type SyncState } from './services/syncEngine';
import { wordsRepo } from './db/wordsRepository';

function MainApp() {
  const { user, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('study');
  const [syncState, setSyncState] = useState<SyncState>(navigator.onLine ? 'synced' : 'offline');
  const [pendingCount, setPendingCount] = useState(0);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const activeUserId = user?.id || 'local-guest';

  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((state, count) => {
      setSyncState(state);
      setPendingCount(count);
    });

    if (user?.id) {
      syncEngine.syncAll(user.id);
    }

    const handleOnline = () => {
      if (user?.id) syncEngine.syncAll(user.id);
    };

    window.addEventListener('online', handleOnline);
    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
    };
  }, [user?.id]);

  const handleManualSync = () => {
    if (user?.id) {
      syncEngine.syncAll(user.id);
    } else {
      setIsAuthOpen(true);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        syncState={syncState}
        pendingCount={pendingCount}
        userEmail={user?.email}
        onLogout={signOut}
        onOpenAuth={() => setIsAuthOpen(true)}
        onManualSync={handleManualSync}
      />

      <main className="w-full flex-1 flex flex-col items-center justify-center p-2">
        {activeTab === 'study' && (
          <StudyDeck userId={activeUserId} onNavigateToAdd={() => setActiveTab('add')} />
        )}
        {activeTab === 'add' && <AddWordForm userId={activeUserId} />}
        {activeTab === 'mastered' && <DeckManager userId={activeUserId} />}
      </main>

      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
```

- [ ] **Step 3: Run all tests and verify full suite passes**

Run: `npm test`
Expected: ALL PASS

- [ ] **Step 4: Verify production build passes**

Run: `npm run build`
Expected: Build succeeds with Service Worker generated in `dist/`

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat: complete end-to-end integration and PWA configuration"
```
