import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, RotateCcw, Trash2, CheckCircle2, BookOpen } from 'lucide-react';
import { db } from '../db/decklyDb';
import { wordsRepo } from '../db/wordsRepository';
import { syncEngine } from '../services/syncEngine';

interface DeckManagerProps {
  userId: string;
}

export default function DeckManager({ userId }: DeckManagerProps) {
  const [subTab, setSubTab] = useState<'mastered' | 'active'>('mastered');
  const [search, setSearch] = useState('');

  const words = useLiveQuery(
    () => db.words.where('status').equals(subTab).and(w => !w.is_deleted).toArray(),
    [subTab]
  );

  const filteredWords = words?.filter(w =>
    w.word.toLowerCase().includes(search.toLowerCase()) ||
    (w.notes && w.notes.toLowerCase().includes(search.toLowerCase()))
  );

  const handleRestore = async (id: string) => {
    await wordsRepo.restoreToDeck(id);
    syncEngine.triggerDebouncedSync(userId);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Delete this word?')) {
      await wordsRepo.deleteWord(id);
      syncEngine.triggerDebouncedSync(userId);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
      {/* Sub Tabs */}
      <div className="flex items-center gap-2 p-1 bg-slate-800/80 rounded-xl border border-slate-700/60">
        <button
          onClick={() => setSubTab('mastered')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition ${
            subTab === 'mastered' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Mastered ({words?.length ?? 0})
        </button>
        <button
          onClick={() => setSubTab('active')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition ${
            subTab === 'active' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Active Deck
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={`Search ${subTab} words...`}
          className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />
      </div>

      {/* Words List */}
      <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto pr-1">
        {filteredWords && filteredWords.length > 0 ? (
          filteredWords.map(item => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3.5 bg-slate-800/70 border border-slate-700/60 rounded-xl"
            >
              <div className="flex flex-col">
                <span className="text-sm font-bold text-white">{item.word}</span>
                {item.notes && (
                  <span className="text-xs text-slate-400 italic mt-0.5">"{item.notes}"</span>
                )}
                <span className="text-[10px] text-slate-500 mt-1">
                  Added {new Date(item.created_at).toLocaleDateString()}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {subTab === 'mastered' && (
                  <button
                    onClick={() => handleRestore(item.id)}
                    title="Restore to Deck"
                    className="p-2 rounded-lg bg-slate-700 hover:bg-indigo-600 text-slate-300 hover:text-white transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={() => handleDelete(item.id)}
                  title="Delete Word"
                  className="p-2 rounded-lg bg-slate-700 hover:bg-rose-600 text-slate-300 hover:text-white transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-10 text-xs text-slate-500">
            No words found.
          </div>
        )}
      </div>
    </div>
  );
}
