import {
  BookOpen,
  CloudAlert,
  CloudOff,
  Layers,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  WifiOff,
} from 'lucide-react';
import type { SyncState } from '../services/syncEngine';
import type { Theme } from '../lib/theme';
import BrandMark from './BrandMark';

export type TabType = 'study' | 'add' | 'deck';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  activeCount?: number;
  syncState: SyncState;
  pendingCount: number;
  userEmail?: string | null;
  theme: Theme;
  onToggleTheme: () => void;
  onLogout: () => void;
  onOpenAuth: () => void;
  onManualSync?: () => void;
}

const SYNC_TITLE: Record<SyncState, string> = {
  synced: 'All your words are saved in your account.',
  syncing: 'Saving your words and looking for new ones.',
  offline: 'No internet. Your words are safe on this device and go up later.',
  error: "Couldn't sync. Your words are safe on this device. Tap to try again.",
  'signed-out': 'Your words are only on this device. Sign in to see them on the others.',
};

/** From 640 to 767px the tabs are in the top bar and a long status would cover them. Only its icon and number show there. */
const LONG_STATUS = 'sm:max-md:sr-only';

const NAV_ITEMS: { id: TabType; label: string; icon: typeof Layers }[] = [
  { id: 'study', label: 'Study', icon: Layers },
  { id: 'add', label: 'Add', icon: Plus },
  { id: 'deck', label: 'Deck', icon: BookOpen },
];

export default function Header({
  activeTab,
  onTabChange,
  activeCount = 0,
  syncState,
  pendingCount,
  userEmail,
  theme,
  onToggleTheme,
  onLogout,
  onOpenAuth,
  onManualSync,
}: HeaderProps) {
  const waiting = pendingCount > 0 ? ` (${pendingCount})` : '';

  return (
    <>
      <header className="sticky top-0 z-30 w-full chrome-surface border-b border-line">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onTabChange('study')}
            className="flex items-center gap-2 text-ink hover:opacity-80 transition-opacity rounded-md py-1"
          >
            <BrandMark className="w-[22px] h-[22px] shrink-0" />
            <span className="font-semibold text-[15px] tracking-[-0.02em]">Deckly</span>
          </button>

          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={onManualSync}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap text-secondary hover:text-ink hover:bg-subtle transition-colors"
              title={SYNC_TITLE[syncState]}
            >
              {syncState === 'synced' && (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-learned shrink-0" aria-hidden="true" />
                  <span>Synced</span>
                </>
              )}
              {syncState === 'syncing' && (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-accent animate-spin shrink-0" />
                  <span>Syncing...</span>
                </>
              )}
              {syncState === 'offline' && (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-later shrink-0" />
                  <span className="text-later">Offline{waiting}</span>
                </>
              )}
              {syncState === 'error' && (
                <>
                  <CloudAlert className="w-3.5 h-3.5 text-later shrink-0" />
                  <span className="text-later"><span className={LONG_STATUS}>Not synced</span>{waiting}</span>
                </>
              )}
              {syncState === 'signed-out' && (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-muted shrink-0" />
                  <span><span className={LONG_STATUS}>{userEmail ? 'Sign in to sync' : 'On this device'}</span>{waiting}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:text-ink hover:bg-subtle transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {userEmail ? (
              <div className="flex items-center gap-1 pl-0.5">
                <span className="text-xs text-muted hidden lg:inline max-w-[136px] truncate mr-1">
                  {userEmail}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-secondary hover:text-danger hover:bg-danger/10 transition-colors"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="ml-0.5 text-xs font-medium bg-ink text-surface hover:opacity-90 active:scale-[0.98] px-3 py-1.5 rounded-lg whitespace-nowrap transition"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 inset-x-0 z-30 chrome-surface border-t border-line pb-[env(safe-area-inset-bottom)] sm:fixed sm:top-0 sm:bottom-auto sm:left-1/2 sm:-translate-x-1/2 sm:inset-x-auto sm:z-40 sm:h-14 sm:bg-transparent sm:backdrop-blur-none sm:border-0 sm:pb-0"
      >
        <div className="grid grid-cols-3 h-14 max-w-md mx-auto px-2 sm:flex sm:items-center sm:gap-1 sm:h-full sm:max-w-none sm:px-0">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-lg transition-colors active:scale-[0.97] sm:px-3 sm:py-1.5 ${
                  active
                    ? 'text-accent sm:text-ink sm:bg-subtle font-medium'
                    : 'text-muted sm:text-secondary hover:text-ink sm:hover:bg-subtle/60 font-normal'
                }`}
              >
                <Icon className="w-[18px] h-[18px] sm:hidden" strokeWidth={active ? 2.1 : 1.75} />
                <span className="text-[11px] sm:text-[13px] leading-none">{label}</span>
                {id === 'study' && activeCount > 0 && (
                  <span
                    className={`hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] tabular-nums ${
                      active ? 'bg-surface text-ink' : 'bg-subtle text-secondary'
                    }`}
                  >
                    {activeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
