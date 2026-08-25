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
