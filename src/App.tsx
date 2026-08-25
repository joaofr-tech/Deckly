import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header, { type TabType } from './components/Header';
import StudyDeck from './components/StudyDeck';
import AddWordForm from './components/AddWordForm';
import DeckManager from './components/DeckManager';
import AuthModal from './components/AuthModal';
import { syncEngine, type SyncState } from './services/syncEngine';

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
