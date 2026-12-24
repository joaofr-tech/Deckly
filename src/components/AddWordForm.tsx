import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Plus, X } from 'lucide-react';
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
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const existingWords = useLiveQuery(() => wordsRepo.getAllWords(userId), [userId]);

  useEffect(() => {
    wordInputRef.current?.focus();
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  const duplicateMatch = useMemo(() => {
    const query = word.trim().toLowerCase();
    if (!query || !existingWords) return null;
    return existingWords.find(item => item.word.toLowerCase() === query) ?? null;
  }, [existingWords, word]);

  const handleSave = async () => {
    const trimmed = word.trim();
    if (!trimmed) return;

    const saved = await wordsRepo.addWord(userId, trimmed, notes.trim());
    setRecentWords(prev => [saved, ...prev.slice(0, 9)]);
    setWord('');
    setNotes('');
    setJustAdded(true);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => setJustAdded(false), 1100);

    syncEngine.triggerDebouncedSync(userId);
    onWordAdded?.(saved);
    wordInputRef.current?.focus();
  };

  const handleRemoveRecent = async (id: string) => {
    await wordsRepo.deleteWord(id);
    setRecentWords(prev => prev.filter(item => item.id !== id));
    syncEngine.triggerDebouncedSync(userId);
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
    <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-24 sm:pb-12 flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink">Add words</h1>
        <p className="text-sm text-secondary mt-1">
          Save words as you watch or read.
        </p>
      </div>

      {/* Unified paper-card composer */}
      <div className="bg-surface border border-line rounded-2xl shadow-card overflow-hidden focus-within:border-line-strong transition-colors">
        <div className="px-5 pt-4 pb-3">
          <label htmlFor="add-word-input" className="sr-only">
            English word or phrase
          </label>
          <input
            id="add-word-input"
            ref={wordInputRef}
            type="text"
            value={word}
            onChange={e => setWord(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="English word or phrase..."
            autoComplete="off"
            className="w-full bg-transparent text-lg font-medium text-ink placeholder:text-muted focus:outline-none tracking-[-0.01em]"
          />
        </div>

        <div className="mx-5 border-t border-line" />

        <div className="px-5 py-3">
          <label htmlFor="add-note-input" className="sr-only">
            Note or context
          </label>
          <input
            id="add-note-input"
            type="text"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Meaning, translation, or context (optional)"
            className="w-full bg-transparent text-base sm:text-sm text-secondary placeholder:text-muted focus:outline-none"
          />
        </div>

        {duplicateMatch && (
          <div className="px-5 pb-3 text-xs text-later" role="status">
            {duplicateMatch.status === 'active'
              ? 'Already in your active deck.'
              : 'Already in mastered. Saving adds a new card.'}
          </div>
        )}

        <div className="px-5 py-3 bg-canvas/60 border-t border-line flex items-center justify-between gap-3">
          <span className="text-xs text-muted hidden sm:inline">
            Enter to add, Esc to clear
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={!word.trim()}
            className={`ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium active:scale-[0.98] transition-colors duration-150 ${
              justAdded
                ? 'bg-learned text-white'
                : 'bg-accent hover:bg-accent-hover text-white disabled:opacity-40 disabled:hover:bg-accent'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" />
                Added
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Add word
              </>
            )}
          </button>
        </div>
      </div>

      {/* Session additions — flat hairline list */}
      {recentWords.length > 0 && (
        <section aria-label="Added this session" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-medium text-secondary">
              Added this session
            </h2>
            <span className="text-xs text-muted tabular-nums">{recentWords.length}</span>
          </div>

          <ul className="bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden">
            {recentWords.map(item => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink truncate">{item.word}</p>
                  {item.notes && (
                    <p className="text-xs text-secondary truncate mt-0.5">{item.notes}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveRecent(item.id)}
                  title="Remove word"
                  aria-label={`Remove ${item.word}`}
                  className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
