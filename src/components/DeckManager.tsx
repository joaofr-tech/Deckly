import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { wordsRepo } from '../db/wordsRepository';
import { syncEngine } from '../services/syncEngine';
import type { WordItem } from '../types/word';

export type DeckFilter = 'active' | 'mastered';

interface DeckManagerProps {
  userId: string;
  initialFilter?: DeckFilter;
  onNavigateToAdd?: () => void;
}

const UNDO_TIMEOUT_MS = 5000;

export default function DeckManager({
  userId,
  initialFilter = 'active',
  onNavigateToAdd,
}: DeckManagerProps) {
  const [filter, setFilter] = useState<DeckFilter>(initialFilter);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWord, setEditWord] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletedItem, setDeletedItem] = useState<WordItem | null>(null);

  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    if (editingId) editInputRef.current?.focus();
  }, [editingId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const activeWords = useLiveQuery(() => wordsRepo.getWords(userId, 'active'), [userId]);
  const masteredWords = useLiveQuery(() => wordsRepo.getWords(userId, 'mastered'), [userId]);

  const currentList = filter === 'active' ? activeWords : masteredWords;

  const filteredWords = useMemo(() => {
    if (!currentList) return undefined;
    const q = search.trim().toLowerCase();
    const list = q
      ? currentList.filter(
          w =>
            w.word.toLowerCase().includes(q) ||
            (w.notes && w.notes.toLowerCase().includes(q))
        )
      : currentList;
    return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [currentList, search]);

  const startEdit = (item: WordItem) => {
    setConfirmDeleteId(null);
    setEditingId(item.id);
    setEditWord(item.word);
    setEditNotes(item.notes ?? '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditWord('');
    setEditNotes('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editWord.trim()) return;
    await wordsRepo.updateWord(editingId, editWord, editNotes);
    syncEngine.triggerDebouncedSync(userId);
    cancelEdit();
  };

  const handleMarkMastered = async (id: string) => {
    await wordsRepo.markMastered(id);
    syncEngine.triggerDebouncedSync(userId);
  };

  const handleRestore = async (id: string) => {
    await wordsRepo.restoreToDeck(id);
    syncEngine.triggerDebouncedSync(userId);
  };

  const handleConfirmDelete = async (item: WordItem) => {
    setConfirmDeleteId(null);
    await wordsRepo.deleteWord(item.id);
    syncEngine.triggerDebouncedSync(userId);

    setDeletedItem(item);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setDeletedItem(null), UNDO_TIMEOUT_MS);
  };

  const handleUndoDelete = async () => {
    if (!deletedItem) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const toRestore = deletedItem;
    setDeletedItem(null);
    await wordsRepo.undoDelete(toRestore.id);
    syncEngine.triggerDebouncedSync(userId);
  };

  const activeCount = activeWords?.length ?? 0;
  const masteredCount = masteredWords?.length ?? 0;

  return (
    <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-24 sm:pb-12 flex flex-col gap-5">
      {/* Header + underline filter tabs with accurate counts */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink">Deck</h1>
          {deletedItem && (
            <div
              role="status"
              className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-surface border border-line text-xs text-secondary"
            >
              <span>
                Deleted <strong className="font-medium text-ink">{deletedItem.word}</strong>
              </span>
              <button
                type="button"
                onClick={handleUndoDelete}
                className="font-medium text-accent hover:underline"
              >
                Undo
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-6 border-b border-line" role="tablist" aria-label="Deck filter">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'active'}
            onClick={() => {
              setFilter('active');
              setConfirmDeleteId(null);
              cancelEdit();
            }}
            className={`pb-2.5 -mb-px border-b-2 text-sm font-medium transition-colors inline-flex items-center gap-2 ${
              filter === 'active'
                ? 'border-accent text-accent'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <span>Active</span>
            <span className="text-xs tabular-nums text-muted">{activeCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={filter === 'mastered'}
            onClick={() => {
              setFilter('mastered');
              setConfirmDeleteId(null);
              cancelEdit();
            }}
            className={`pb-2.5 -mb-px border-b-2 text-sm font-medium transition-colors inline-flex items-center gap-2 ${
              filter === 'mastered'
                ? 'border-accent text-accent'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            <span>Mastered</span>
            <span className="text-xs tabular-nums text-muted">{masteredCount}</span>
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={`Search ${filter} words...`}
          aria-label={`Search ${filter} words`}
          className="w-full h-10 pl-10 pr-9 bg-surface border border-line rounded-xl text-base sm:text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted hover:text-ink"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Word list */}
      {filteredWords && filteredWords.length > 0 ? (
        <ul className="bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden shadow-card">
          {filteredWords.map(item => {
            const isEditing = editingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;

            if (isEditing) {
              return (
                <li key={item.id} className="p-4 bg-canvas/40">
                  <form onSubmit={handleSaveEdit} className="flex flex-col gap-2.5">
                    <input
                      ref={editInputRef}
                      type="text"
                      value={editWord}
                      onChange={e => setEditWord(e.target.value)}
                      onKeyDown={e => e.key === 'Escape' && cancelEdit()}
                      aria-label="Edit word"
                      placeholder="Word"
                      className="w-full px-3 py-2 rounded-lg bg-surface border border-line text-base sm:text-sm font-medium text-ink placeholder:text-muted focus:outline-none focus:border-accent"
                    />
                    <input
                      type="text"
                      value={editNotes}
                      onChange={e => setEditNotes(e.target.value)}
                      onKeyDown={e => e.key === 'Escape' && cancelEdit()}
                      aria-label="Edit note"
                      placeholder="Note or context (optional)"
                      className="w-full px-3 py-2 rounded-lg bg-surface border border-line text-base sm:text-xs text-secondary placeholder:text-muted focus:outline-none focus:border-accent"
                    />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-secondary hover:text-ink hover:bg-subtle transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!editWord.trim()}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-accent hover:bg-accent-hover text-white disabled:opacity-40 transition-colors"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                </li>
              );
            }

            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-canvas/50 transition-colors"
              >
                <div className="min-w-0 flex-1 py-0.5">
                  <p className="text-[15px] font-medium text-ink tracking-[-0.01em] break-words">
                    {item.word}
                  </p>
                  {item.notes && (
                    <p className="text-[13px] text-secondary mt-0.5 leading-snug break-words">
                      {item.notes}
                    </p>
                  )}
                </div>

                {isConfirmingDelete ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium text-secondary hover:text-ink hover:bg-subtle transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(item)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-danger text-white hover:opacity-90 transition-opacity"
                    >
                      Delete
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      title="Edit word"
                      aria-label={`Edit ${item.word}`}
                      className="p-2 rounded-lg text-muted hover:text-ink hover:bg-subtle transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {filter === 'mastered' ? (
                      <button
                        type="button"
                        onClick={() => handleRestore(item.id)}
                        title="Restore to deck"
                        aria-label={`Restore ${item.word} to deck`}
                        className="p-2 rounded-lg text-muted hover:text-accent hover:bg-accent/10 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleMarkMastered(item.id)}
                        title="Mark as mastered"
                        aria-label={`Mark ${item.word} as mastered`}
                        className="p-2 rounded-lg text-muted hover:text-accent hover:bg-accent/10 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      title="Delete word"
                      aria-label={`Delete ${item.word}`}
                      className="p-2 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : filteredWords ? (
        <div className="py-12 px-4 text-center flex flex-col items-center gap-2">
          {search.trim() ? (
            <>
              <p className="text-sm font-medium text-ink">No words match "{search.trim()}"</p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-xs font-medium text-accent hover:underline mt-1"
              >
                Clear search
              </button>
            </>
          ) : filter === 'active' ? (
            <>
              <p className="text-sm font-medium text-ink">No active words yet</p>
              <p className="text-xs text-secondary max-w-xs">
                Words you add show up here and in Study.
              </p>
              {onNavigateToAdd && (
                <button
                  type="button"
                  onClick={onNavigateToAdd}
                  className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add words
                </button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-ink">No mastered words yet</p>
              <p className="text-xs text-secondary max-w-xs">
                Words you mark as learned in Study will appear here.
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
