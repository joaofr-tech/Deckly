import { CloudAlert, CloudOff, Layers, LogOut, Plus, WifiOff } from 'lucide-react';
import type { SyncState } from '../services/syncEngine';
import BrandMark from './BrandMark';

export type TabType = 'study' | 'add';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  dueCount: number;
  syncState: SyncState;
  pendingCount: number;
  userEmail?: string | null;
  onSignOut: () => void;
  onOpenAuth: () => void;
  onManualSync: () => void;
}

/** While the words go up and down as they should, the top bar says nothing about it. */
const SYNC_NOTICE: Partial<Record<SyncState, { icon: typeof WifiOff; text: string; title: string }>> = {
  offline: {
    icon: WifiOff, text: 'Offline', title: 'No internet. Your words are safe on this device and go up later.'
  },
  error: {
    icon: CloudAlert, text: 'Not synced', title: "Couldn't sync. Your words are safe on this device. Tap to try again."
  },
  'signed-out': {
    icon: CloudOff, text: 'Sign in to sync', title: 'Your session ended. Sign in to sync your words.'
  },
};

const NAV_ITEMS: { id: TabType; label: string; icon: typeof Layers }[] = [
  { id: 'study', label: 'Recall', icon: Layers },
  { id: 'add', label: 'Add', icon: Plus },
];

export default function Header({
  activeTab,
  onTabChange,
  dueCount,
  syncState,
  pendingCount,
  userEmail,
  onSignOut,
  onOpenAuth,
  onManualSync,
}: HeaderProps) {
  const isGuest = syncState === 'signed-out' && !userEmail;
  const notice = isGuest ? undefined : SYNC_NOTICE[syncState];

  return (
    <>
      <header data-sync={syncState} className="sticky top-0 z-30 w-full chrome-surface border-b border-line">
        <div className="max-w-3xl lg:max-w-5xl mx-auto px-4 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onTabChange('study')}
            className="flex items-center gap-2 text-ink hover:opacity-80 transition-opacity rounded-md py-1"
          >
            <BrandMark className="w-[22px] h-[22px] shrink-0" />
            <span className="font-semibold text-[15px] tracking-[-0.02em]">Deckly</span>
          </button>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {notice && (
              <button
                type="button"
                onClick={onManualSync}
                title={notice.title}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap text-later hover:bg-subtle transition-colors"
              >
                <notice.icon className="w-3.5 h-3.5 shrink-0" />
                {notice.text}{pendingCount > 0 && ` (${pendingCount})`}
              </button>
            )}

            {userEmail ? (
              <div className="flex items-center gap-1 pl-0.5">
                <span className="text-xs text-muted hidden lg:inline max-w-[136px] truncate mr-1">
                  {userEmail}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-8 h-8 rounded-md flex items-center justify-center text-secondary hover:text-danger hover:bg-danger/10 transition-colors"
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
                className="ml-0.5 text-xs font-medium bg-accent hover:bg-accent-hover text-white active:scale-[0.98] px-3 py-1.5 rounded-md whitespace-nowrap transition"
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
        <div className="grid grid-cols-2 h-14 max-w-md mx-auto px-2 sm:flex sm:items-center sm:gap-1 sm:h-full sm:max-w-none sm:px-0">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-md transition-colors active:scale-[0.97] sm:px-3 sm:py-1.5 ${
                  active
                    ? 'text-accent sm:bg-accent/[0.07] font-medium'
                    : 'text-muted sm:text-secondary hover:text-ink sm:hover:bg-subtle/60 font-normal'
                }`}
              >
                <Icon className="w-[18px] h-[18px] sm:hidden" strokeWidth={active ? 2.1 : 1.75} />
                <span className="text-[11px] sm:text-[13px] leading-none">{label}</span>
                {id === 'study' && dueCount > 0 && (
                  <span
                    className={`hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] tabular-nums ${
                      active ? 'bg-surface text-accent' : 'bg-subtle text-secondary'
                    }`}
                  >
                    {dueCount}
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
