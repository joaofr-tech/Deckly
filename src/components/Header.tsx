import { Sparkles, PlusCircle, CheckCircle2, RefreshCw, WifiOff, CloudAlert, CloudCheck, CloudOff, LogOut, User as UserIcon } from 'lucide-react';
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

const SYNC_TITLE: Record<SyncState, string> = {
  synced: 'All your words are saved in your account.',
  syncing: 'Saving your words and looking for new ones.',
  offline: 'No internet. Your words are safe on this device and go up later.',
  error: "Couldn't sync. Your words are safe on this device. Tap to try again.",
  'signed-out': 'Your words are only on this device. Sign in to see them on the others.'
};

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
  const waiting = pendingCount > 0 ? ` (${pendingCount})` : '';

  return (
    <header className="w-full max-w-2xl mx-auto px-4 py-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/20">
            D
          </div>
          <span className="font-extrabold text-xl tracking-tight text-white">Deckly</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onManualSync}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap bg-slate-800 border border-slate-700 text-slate-300 transition-colors hover:border-slate-600"
            title={SYNC_TITLE[syncState]}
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
            {syncState === 'offline' && (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-400">Offline{waiting}</span>
              </>
            )}
            {syncState === 'error' && (
              <>
                <CloudAlert className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-400">Not synced{waiting}</span>
              </>
            )}
            {syncState === 'signed-out' && (
              <>
                <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                <span>{userEmail ? 'Sign in to sync' : 'On this device'}{waiting}</span>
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
              className="flex items-center gap-1 text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition"
            >
              <UserIcon className="hidden sm:block w-3.5 h-3.5" />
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
