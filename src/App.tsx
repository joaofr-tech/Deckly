import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header, { type TabType } from './components/Header';
import StudyDeck from './components/StudyDeck';
import AddWordForm, { EMPTY_DRAFT } from './components/AddWordForm';
import WordList from './components/WordList';
import AuthModal from './components/AuthModal';
import SignOutDialog from './components/SignOutDialog';
import { GUEST_ID } from './db/decklyDb';
import { wordsRepo } from './db/wordsRepository';
import { wordsForToday } from './lib/schedule';
import { useNow } from './lib/useNow';
import { syncEngine, type SyncState } from './services/syncEngine';

const LOOK_FOR_NEWS_MS = 30_000;
/** Coming back after this long is like opening the app: it starts with the words to review. */
const START_AGAIN_MS = 5 * 60_000;

function MainApp() {
  const { user, hasSession, linkResult, clearLinkResult, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('study');
  const [draft, setDraft] = useState(EMPTY_DRAFT); // here, so a look at the other tab does not lose it
  const [engineState, setEngineState] = useState<SyncState>('syncing');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isSignOutOpen, setIsSignOutOpen] = useState(false);
  const time = useNow();

  const activeUserId = user?.id ?? GUEST_ID;
  const words = useLiveQuery(() => wordsRepo.getAllWords(activeUserId), [activeUserId]);
  const pendingCount = useLiveQuery(() => wordsRepo.countPendingSyncWords(activeUserId), [activeUserId]) ?? 0;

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

  useEffect(() => {
    let leftAt = Date.now();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') leftAt = Date.now();
      else if (Date.now() - leftAt >= START_AGAIN_MS) setActiveTab('study');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const handleManualSync = () => {
    if (syncState === 'signed-out') setIsAuthOpen(true);
    else syncEngine.syncAll(activeUserId);
  };

  const handleSignOut = () => {
    setIsSignOutOpen(true);
    syncEngine.syncAll(activeUserId); // what still waits goes up while the question is on the screen
  };

  return (
    <div className="min-h-[100svh] bg-canvas text-ink flex flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        dueCount={wordsForToday(words ?? [], time).length}
        syncState={syncState}
        pendingCount={pendingCount}
        userEmail={user?.email}
        onSignOut={handleSignOut}
        onOpenAuth={() => setIsAuthOpen(true)}
        onManualSync={handleManualSync}
      />

      <main className="w-full flex-1 flex flex-col">
        {activeTab === 'study' ? (
          <StudyDeck userId={activeUserId} words={words} time={time} onNavigateToAdd={() => setActiveTab('add')} />
        ) : (
          <div className="w-full max-w-[472px] mx-auto px-4 pt-4 sm:pt-8 pb-24 sm:pb-12 flex flex-col gap-8">
            <AddWordForm userId={activeUserId} words={words} draft={draft} onDraftChange={setDraft} />
            <WordList userId={activeUserId} words={words} time={time} />
          </div>
        )}
      </main>

      {isSignOutOpen && user && (
        <SignOutDialog
          waiting={pendingCount}
          sending={syncState === 'syncing'}
          onSignOut={signOut}
          onClose={() => setIsSignOutOpen(false)}
        />
      )}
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
