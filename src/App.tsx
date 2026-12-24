import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header, { type TabType } from './components/Header';
import StudyDeck from './components/StudyDeck';
import AddWordForm from './components/AddWordForm';
import DeckManager, { type DeckFilter } from './components/DeckManager';
import AuthModal from './components/AuthModal';
import { GUEST_ID } from './db/decklyDb';
import { wordsRepo } from './db/wordsRepository';
import { syncEngine, type SyncState } from './services/syncEngine';
import { useTheme } from './lib/theme';

const LOOK_FOR_NEWS_MS = 30_000;

function MainApp() {
  const { user, hasSession, linkResult, clearLinkResult, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<TabType>('study');
  const [deckFilter, setDeckFilter] = useState<DeckFilter>('active');
  const [engineState, setEngineState] = useState<SyncState>('syncing');
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const activeUserId = user?.id ?? GUEST_ID;
  const pendingCount = useLiveQuery(() => wordsRepo.countPendingSyncWords(activeUserId), [activeUserId]) ?? 0;
  const activeCount = useLiveQuery(
    async () => (await wordsRepo.getWords(activeUserId, 'active')).length,
    [activeUserId]
  ) ?? 0;

  let syncState: SyncState = user ? engineState : 'signed-out';
  if (syncState === 'synced' && pendingCount > 0) syncState = 'syncing'; // a change waits for the next sync

  useEffect(() => syncEngine.subscribe(setEngineState), []);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;

    const sync = () => { syncEngine.syncAll(userId); };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncEngine.restart(userId);
      else syncEngine.flush(userId);
    };
    sync();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', sync);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') sync();
    }, LOOK_FOR_NEWS_MS);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', sync);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
      clearInterval(timer);
    };
  }, [user?.id, hasSession]);

  const handleManualSync = () => {
    if (syncState === 'signed-out') setIsAuthOpen(true);
    else syncEngine.syncAll(activeUserId);
  };

  const handleSignOut = async () => {
    const countWaiting = () => wordsRepo.countPendingSyncWords(activeUserId);
    if (await countWaiting() > 0) await syncEngine.syncAll(activeUserId);

    const left = await countWaiting();
    const warning =
      `${left === 1 ? '1 word has' : `${left} words have`} changes that did not go up yet. ` +
      'They stay on this device, hidden, and go up when you sign in here again. Sign out anyway?';
    if (left === 0 || window.confirm(warning)) await signOut();
  };

  const openDeck = (filter: DeckFilter = 'active') => {
    setDeckFilter(filter);
    setActiveTab('deck');
  };

  return (
    <div className="min-h-[100svh] bg-canvas text-ink flex flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={tab => {
          if (tab === 'deck') setDeckFilter('active');
          setActiveTab(tab);
        }}
        activeCount={activeCount}
        syncState={syncState}
        pendingCount={pendingCount}
        userEmail={user?.email}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogout={handleSignOut}
        onOpenAuth={() => setIsAuthOpen(true)}
        onManualSync={handleManualSync}
      />

      <main className="w-full flex-1 flex flex-col">
        {activeTab === 'study' && (
          <StudyDeck
            userId={activeUserId}
            onNavigateToAdd={() => setActiveTab('add')}
            onNavigateToMastered={() => openDeck('mastered')}
          />
        )}
        {activeTab === 'add' && <AddWordForm userId={activeUserId} />}
        {activeTab === 'deck' && (
          <DeckManager
            userId={activeUserId}
            initialFilter={deckFilter}
            onNavigateToAdd={() => setActiveTab('add')}
          />
        )}
      </main>

      {(isAuthOpen || linkResult) && (
        <AuthModal
          key={linkResult ?? 'manual'}
          onClose={() => {
            setIsAuthOpen(false);
            clearLinkResult();
          }}
        />
      )}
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
