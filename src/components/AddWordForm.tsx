import React, { useState, useRef, useEffect } from 'react';
import { Plus, Check, CornerDownLeft, Sparkles } from 'lucide-react';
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

  useEffect(() => {
    wordInputRef.current?.focus();
  }, []);

  const handleSave = async () => {
    if (!word.trim()) return;

    const saved = await wordsRepo.addWord(userId, word.trim(), notes.trim());
    setRecentWords(prev => [saved, ...prev.slice(0, 7)]);
    setWord('');
    setNotes('');
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);

    syncEngine.triggerDebouncedSync(userId);
    if (onWordAdded) onWordAdded(saved);
    wordInputRef.current?.focus();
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
    <div className="w-full max-w-md mx-auto px-4 py-6 flex flex-col gap-6">
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl backdrop-blur">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-bold text-white">Quick Add</h2>
          </div>
          <span className="text-[10px] text-slate-400 bg-slate-900 px-2 py-1 rounded border border-slate-700">
            Series Mode
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              English Word or Phrase
            </label>
            <div className="relative">
              <input
                ref={wordInputRef}
                type="text"
                value={word}
                onChange={e => setWord(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type English word..."
                className="w-full px-4 py-3 bg-slate-900 border border-slate-700 rounded-xl text-white font-medium placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-base transition"
              />
              <div className="absolute right-3 top-3.5 flex items-center gap-1 text-[11px] text-slate-500">
                <CornerDownLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Enter</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Optional Note / Context (e.g. Severance S2E4)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Context / definition (optional)..."
              className="w-full px-3.5 py-2 bg-slate-900/70 border border-slate-700/80 rounded-lg text-slate-300 text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-500">
              Press <kbd className="px-1 py-0.5 bg-slate-900 rounded border border-slate-700 text-slate-400">Esc</kbd> to clear
            </span>
            <button
              type="button"
              onClick={handleSave}
              disabled={!word.trim()}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:hover:bg-indigo-600'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4" /> Added!
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> Add to Deck
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Recent Words Section */}
      {recentWords.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-1">
            Added this session ({recentWords.length})
          </h3>
          <div className="flex flex-col gap-1.5">
            {recentWords.map(item => (
              <div
                key={item.id}
                className="flex items-center justify-between px-3.5 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl"
              >
                <div>
                  <span className="text-sm font-semibold text-white">{item.word}</span>
                  {item.notes && (
                    <span className="text-xs text-slate-400 ml-2">"{item.notes}"</span>
                  )}
                </div>
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                  Active in Deck
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
