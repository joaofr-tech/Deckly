import { useState, useEffect, useCallback, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Check, Plus, RotateCcw } from 'lucide-react';
import { wordsRepo } from '../db/wordsRepository';
import { syncEngine } from '../services/syncEngine';
import SwipeCard from './SwipeCard';
import type { WordItem } from '../types/word';

interface StudyDeckProps {
  userId: string;
  onNavigateToAdd: () => void;
  onNavigateToMastered?: () => void;
}

interface LastAction {
  card: WordItem;
  kind: 'mastered' | 'again';
}

const EXIT_DELAY_MS = 190;
const UNDO_TIMEOUT_MS = 5000;

export default function StudyDeck({
  userId,
  onNavigateToAdd,
  onNavigateToMastered,
}: StudyDeckProps) {
  const activeWords = useLiveQuery(() => wordsRepo.getWords(userId, 'active'), [userId]);
  const masteredWords = useLiveQuery(() => wordsRepo.getWords(userId, 'mastered'), [userId]);

  const [currentCard, setCurrentCard] = useState<WordItem | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [exitDirection, setExitDirection] = useState<'up' | 'down' | null>(null);
  const [lastAction, setLastAction] = useState<LastAction | null>(null);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);

  const pickNextCard = useCallback((words: WordItem[], excludeId?: string) => {
    if (!words || words.length === 0) {
      setCurrentCard(null);
      setRevealed(false);
      return;
    }

    let pool = words.length > 1 && excludeId ? words.filter(w => w.id !== excludeId) : words;
    const unseen = pool.filter(w => !seenIdsRef.current.has(w.id));
    if (unseen.length > 0) {
      pool = unseen;
    } else {
      seenIdsRef.current.clear();
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    seenIdsRef.current.add(chosen.id);
    setCurrentCard(chosen);
    setRevealed(false);
  }, []);

  // Keep the displayed card synced when words arrive or change on another device.
  useEffect(() => {
    if (!activeWords || busyRef.current) return;
    const match = currentCard ? activeWords.find(w => w.id === currentCard.id) : undefined;
    if (match) {
      if (match.word !== currentCard?.word || match.notes !== currentCard?.notes) {
        setCurrentCard(match);
      }
      return;
    }
    pickNextCard(activeWords);
  }, [activeWords, currentCard, pickNextCard]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const showUndo = useCallback((action: LastAction) => {
    setLastAction(action);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setLastAction(null), UNDO_TIMEOUT_MS);
  }, []);

  const commitGrade = useCallback(
    async (direction: 'up' | 'down') => {
      if (!currentCard || busyRef.current) return;
      busyRef.current = true;
      const graded = currentCard;
      const snapshot = activeWords ?? [];
      setExitDirection(direction);

      if (direction === 'up') {
        await wordsRepo.markMastered(graded.id);
        showUndo({ card: graded, kind: 'mastered' });
      } else {
        await wordsRepo.requeueWord(graded.id);
        showUndo({ card: graded, kind: 'again' });
      }
      syncEngine.triggerDebouncedSync(userId);

      const nextWords =
        direction === 'up' ? snapshot.filter(w => w.id !== graded.id) : snapshot;

      exitTimerRef.current = setTimeout(() => {
        setExitDirection(null);
        busyRef.current = false;
        pickNextCard(nextWords, graded.id);
      }, EXIT_DELAY_MS);
    },
    [activeWords, currentCard, pickNextCard, showUndo, userId]
  );

  const handleLearn = useCallback(() => commitGrade('up'), [commitGrade]);
  const handleLearnLater = useCallback(() => commitGrade('down'), [commitGrade]);

  const handleUndo = useCallback(async () => {
    if (!lastAction) return;
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    busyRef.current = false;
    setExitDirection(null);
    const { card, kind } = lastAction;
    setLastAction(null);

    if (kind === 'mastered') {
      await wordsRepo.restoreToDeck(card.id);
      syncEngine.triggerDebouncedSync(userId);
    }
    setCurrentCard(card);
    setRevealed(false);
  }, [lastAction, userId]);

  const handleSaveNote = async (id: string, word: string, notes: string) => {
    await wordsRepo.updateWord(id, word, notes);
    syncEngine.triggerDebouncedSync(userId);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleLearn();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleLearnLater();
      } else if (e.code === 'Space' && currentCard?.notes) {
        if (target?.tagName === 'BUTTON' && target.getAttribute('aria-current') !== 'page') {
          return;
        }
        e.preventDefault();
        if (target?.tagName === 'BUTTON') target.blur();
        setRevealed(prev => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && lastAction) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentCard, handleLearn, handleLearnLater, handleUndo, lastAction]);

  const masteredCount = masteredWords?.length ?? 0;

  if (activeWords === undefined) {
    return (
      <div className="w-full max-w-[440px] mx-auto px-4 pt-12 pb-24 flex flex-col items-center">
        <div className="w-full h-[340px] rounded-2xl bg-surface border border-line animate-pulse" />
      </div>
    );
  }

  if (activeWords.length === 0) {
    return (
      <div className="w-full max-w-md mx-auto px-6 py-16 sm:py-24 pb-28 flex-1 flex flex-col items-center justify-center text-center">
        <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center text-accent mb-5">
          <Check className="w-5 h-5" strokeWidth={2.25} />
        </div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink">All caught up</h1>
        <p className="text-sm text-secondary mt-2 max-w-[30ch] leading-relaxed">
          Your active deck is empty. Add new English words from your computer or phone to review them here.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onNavigateToAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-medium active:scale-[0.98] transition"
          >
            <Plus className="w-4 h-4" />
            Add words
          </button>

          {masteredCount > 0 && onNavigateToMastered && (
            <button
              type="button"
              onClick={onNavigateToMastered}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface border border-line hover:border-line-strong text-ink text-sm font-medium active:scale-[0.98] transition"
            >
              View mastered ({masteredCount})
            </button>
          )}
        </div>

        {lastAction && (
          <div
            role="status"
            className="mt-8 inline-flex items-center gap-3 px-3.5 py-2 rounded-full bg-surface border border-line shadow-card text-xs text-secondary"
          >
            <span>
              Marked <strong className="font-medium text-ink">{lastAction.card.word}</strong> as mastered
            </span>
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Undo
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl mx-auto px-4 sm:px-6 pt-4 pb-20 sm:pt-8 sm:pb-12 flex-1 flex flex-col items-center justify-center">
      {/* Quiet progress header */}
      <div className="w-full max-w-[440px] flex items-center justify-between mb-4 px-1">
        <span className="text-xs font-medium text-secondary tabular-nums">
          {activeWords.length} {activeWords.length === 1 ? 'card' : 'cards'} to review
        </span>
        {masteredCount > 0 && (
          <span className="text-xs text-muted tabular-nums">
            {masteredCount} mastered
          </span>
        )}
      </div>

      {/* Physical flashcard stack */}
      {currentCard && (
        <SwipeCard
          key={currentCard.id}
          card={currentCard}
          hasNext={activeWords.length > 1}
          revealed={revealed}
          exitDirection={exitDirection}
          onToggleReveal={() => setRevealed(prev => !prev)}
          onSwipeUp={handleLearn}
          onSwipeDown={handleLearnLater}
          onSaveNote={handleSaveNote}
        />
      )}

      {/* Primary grading buttons — never covered by the card */}
      <div className="w-full max-w-[440px] grid grid-cols-2 gap-3 mt-6">
        <button
          type="button"
          onClick={handleLearnLater}
          title="Review again later (ArrowDown)"
          className="h-12 px-4 rounded-xl bg-surface border border-line hover:border-line-strong text-ink text-sm font-medium inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
        >
          <ArrowDown className="w-4 h-4 text-later shrink-0" />
          <span>Again</span>
        </button>

        <button
          type="button"
          onClick={handleLearn}
          title="Mark as mastered (ArrowUp)"
          className="h-12 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-medium inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
        >
          <ArrowUp className="w-4 h-4 shrink-0" />
          <span>Got it</span>
        </button>
      </div>

      {/* Subtle desktop shortcut hints & forgiving undo */}
      <div className="w-full max-w-[440px] min-h-[36px] mt-4 flex items-center justify-center">
        {lastAction ? (
          <div
            role="status"
            className="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-surface border border-line text-xs text-secondary"
          >
            <span>
              {lastAction.kind === 'mastered' ? 'Mastered ' : 'Kept '}
              <strong className="font-medium text-ink">{lastAction.card.word}</strong>
            </span>
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Undo
            </button>
          </div>
        ) : (
          <div className="hidden sm:flex items-center gap-5 text-xs text-muted">
            {currentCard?.notes && <span>Space reveal</span>}
            <span>↓ again</span>
            <span>↑ got it</span>
          </div>
        )}
      </div>
    </div>
  );
}
