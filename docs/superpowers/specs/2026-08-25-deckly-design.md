# Deckly: Offline-First Vocabulary Flashcard PWA

## 1. Overview
**Deckly** is an offline-capable Progressive Web Application (PWA) designed for capturing English vocabulary while watching series/movies on a computer and studying them on a smartphone through intuitive vertical card swiping.

### Core Goals:
1. **Rapid Desktop Input:** Ultra-fast keyboard-first single-word entry while watching media.
2. **Mobile Review Experience:** Vertical swipe gesture deck (Swipe Up = "Learn" / Master, Swipe Down = "Learn Later" / Re-queue).
3. **True Offline-First PWA:** Native-like mobile installability with 100% offline capability powered by IndexedDB (`Dexie.js`) and Service Workers (`vite-plugin-pwa`).
4. **Seamless Two-Way Synchronization:** Cloud persistence and cross-device sync via Supabase (Auth + PostgreSQL with Row Level Security).

---

## 2. System Architecture

```mermaid
graph TD
    subgraph Client ["Client Application (PWA)"]
        UI["React UI (Tailwind CSS + Framer Motion)"]
        DexieDB["Local Storage (IndexedDB / Dexie.js)"]
        SyncEngine["Background Sync Engine"]
        ServiceWorker["Vite PWA Service Worker (Cache & Offline Assets)"]
    end

    subgraph Cloud ["Cloud Backend (Supabase)"]
        Auth["Supabase Auth (Email / Password)"]
        RemoteDB["PostgreSQL (Words Table + Row Level Security)"]
    end

    UI <-->|"Instant Read / Write (0ms)"| DexieDB
    DexieDB <-->|"Pull / Push Deltas"| SyncEngine
    SyncEngine <-->|"HTTPS / REST (When Online)"| RemoteDB
    UI <-->|"Session Token"| Auth
    ServiceWorker -->|"Static Asset Serving"| UI
```

### Tech Stack
* **Frontend:** React 18/19, TypeScript, Vite.
* **Styling:** Tailwind CSS.
* **Card Gestures & Transitions:** Framer Motion.
* **Local Database:** Dexie.js (IndexedDB).
* **PWA & Offline Asset Caching:** `vite-plugin-pwa` with Workbox.
* **Icons:** Lucide React.
* **Backend:** Supabase (Auth & PostgreSQL).

---

## 3. Data Model & Schema

### PostgreSQL / Dexie Word Entity
```typescript
export interface WordItem {
  id: string; // UUID v4 (generated client-side via crypto.randomUUID())
  user_id: string; // Supabase user UUID
  word: string; // English word or phrase (trimmed, case-preserved)
  notes?: string; // Optional context (e.g. series name, definition)
  status: 'active' | 'mastered'; // 'active' = in deck, 'mastered' = learned / archived
  created_at: string; // ISO 8601 string
  updated_at: string; // ISO 8601 string
  is_deleted: boolean; // Soft delete flag for sync replication
  sync_status?: 'synced' | 'pending_sync'; // Local-only field in Dexie
}
```

### Database Indexes & Constraints
* `id` PRIMARY KEY.
* `user_id` INDEX + Foreign Key referencing `auth.users(id)` with `ON DELETE CASCADE`.
* `status` INDEX (`user_id`, `status`, `is_deleted`).
* Supabase Row Level Security (RLS) enabled: Users can ONLY select, insert, update, and delete rows where `auth.uid() = user_id`.

---

## 4. Synchronization Engine

### Local-First Strategy
1. **Optimistic Local Mutations:**
   - Any card state update (e.g. marked as `'mastered'`) or new word creation writes immediately to IndexedDB with `sync_status = 'pending_sync'` and `updated_at = new Date().toISOString()`.
   - The UI re-renders with 0ms delay using Dexie reactive live queries.
2. **Push Phase:**
   - Query all local records where `sync_status === 'pending_sync'`.
   - Batch upsert to Supabase: `supabase.from('words').upsert(items)`.
   - Mark local records as `'synced'`.
3. **Pull Phase:**
   - Query Supabase for rows with `updated_at > last_synced_at`.
   - Upsert remote changes into Dexie (remote wins if remote `updated_at >= local.updated_at`).
   - Store new `last_synced_at` timestamp in `localStorage`.
4. **Trigger Triggers:**
   - On application startup / mount.
   - On online event (`window.addEventListener('online')`).
   - Debounced (2 seconds) after any local user modification.
   - Manual pull-to-refresh / sync button click.

---

## 5. UI/UX & User Flows

### A. Study Deck (Card Swiping Mode)
* **Random Card Selector:** Draws a random card from the set of active words (`status === 'active'` and `is_deleted === false`).
* **Mobile Touch Interactions (Framer Motion):**
  - **Swipe Up (Mastered / Learn):** Dragging up reveals a green "Mastered" badge. Drag threshold (>100px) or upward fling velocity triggers card exit to top. Word status transitions to `'mastered'`. Next random card slides in.
  - **Swipe Down (Learn Later):** Dragging down reveals an amber/blue "Learn Later" badge. Drag threshold (>100px) or downward fling velocity triggers card exit to bottom. Word remains `'active'`, returned to deck. Next random card slides in.
* **Desktop Controls:**
  - On-screen buttons: **[ ⬆ Learn ]** (green) and **[ ⬇ Learn Later ]** (neutral/amber).
  - Keyboard shortcuts: `ArrowUp` (Learn), `ArrowDown` (Learn Later).
* **Empty Deck State:**
  - Displays celebratory empty state when no active words remain.
  - Quick action buttons to "Add Words" or "Review Mastered Words".

### B. Rapid Word Entry (Desktop Optimized)
* Auto-focused input field on page load.
* Keyboard Flow:
  - Type word $\rightarrow$ Press **`Enter`** $\rightarrow$ Instantly saves to local deck with micro-feedback tick, clears input, and keeps focus.
  - Press **`Esc`** $\rightarrow$ Clears current draft.
  - Press **`Tab`** $\rightarrow$ Jump to optional Notes field.
* "Recently Added" drawer right below input showing words added in the current session.

### C. Deck Manager & Mastered Words View
* Tabbed view: **Active Deck** vs **Mastered (Archived)**.
* Real-time search filter by word or note.
* Action to "Restore to Deck" for any mastered word.
* Action to delete or edit existing words.

### D. Header & Status Indicators
* Sync status pill:
  - `🟢 Synced` (all changes uploaded)
  - `🟡 Offline (X pending)` (offline queue active)
  - `🔄 Syncing...` (in-flight network request)
* Clean navigation tabs (Study, Add Words, Mastered / Archive, Settings / Account).

---

## 6. PWA & Offline Readiness
* `manifest.json`: Standalone display mode, theme colors, responsive icons (192x192, 512x512, maskable).
* Workbox Service Worker:
  - Caches app shell, JS, CSS, and fonts for immediate offline load.
  - Clean update lifecycle (automatic background refresh).

---

## 7. Error Handling & Edge Cases
* **Offline on First Launch:** If logged in previously, session and cached words load seamlessly from IndexedDB. If new, prompts for login when online.
* **Duplicate Detection:** Case-insensitive warning if word already exists in active deck.
* **Sync Conflicts:** Resolved with Last-Write-Wins (LWW) timestamp comparisons.
* **Sign Out:** Automatically wipes local IndexedDB tables to prevent credential or data bleeding across multiple accounts.
