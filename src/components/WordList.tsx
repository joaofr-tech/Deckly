import { memo, useState, type FormEvent } from 'react';
import { Pencil, Search, Trash2, X } from 'lucide-react';
import { wordsRepo } from '../db/wordsRepository';
import { whenOf } from '../lib/schedule';
import { enrichWordImage, enrichWordPronunciation } from '../services/pronunciationService';
import { syncEngine } from '../services/syncEngine';
import UndoNotice from './UndoNotice';
import type { WordItem } from '../types/word';

interface WordListProps {
  userId: string;
  words: WordItem[] | undefined;
  time: number;
}

/** With fewer words than this, looking is faster than searching. */
const SEARCH_FROM = 8;

const FIELD_CLASS =
  'w-full px-3 py-2 rounded-md bg-surface border border-line text-base sm:text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent';
const SMALL_BUTTON_CLASS = 'px-3 py-1.5 rounded-md text-xs font-medium transition disabled:opacity-40';
const QUIET_CLASS = 'text-secondary hover:text-ink hover:bg-subtle';

function WordList({ userId, words = [], time }: WordListProps) {
  const [search, setSearch] = useState('');
  const [edited, setEdited] = useState<{ id: string; word: string; notes: string } | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<WordItem | null>(null);

  const query = search.trim().toLowerCase();
  const found = words
    .filter(w => w.word.toLowerCase().includes(query) || w.notes?.toLowerCase().includes(query))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!edited?.word.trim()) return;
    const previous = words.find(w => w.id === edited.id);
    const trimmed = edited.word.trim();
    await wordsRepo.updateWord(edited.id, trimmed, edited.notes);
    syncEngine.triggerDebouncedSync(userId);
    if (previous && previous.word !== trimmed) {
      void enrichWordPronunciation(userId, edited.id, trimmed, true);
      void enrichWordImage(userId, edited.id, trimmed, edited.notes, true);
    } else if (previous && (previous.notes ?? '') !== edited.notes.trim() && previous.image_url !== '') {
      void enrichWordImage(userId, edited.id, trimmed, edited.notes, true);
    }
    setEdited(null);
  };

  const handleDelete = async (word: WordItem) => {
    setToDelete(null);
    await wordsRepo.deleteWord(word.id);
    syncEngine.triggerDebouncedSync(userId);
    setDeleted(word);
  };

  const handleUndo = async () => {
    if (!deleted) return;
    setDeleted(null);
    await wordsRepo.undoDelete(deleted.id);
    syncEngine.triggerDebouncedSync(userId);
  };

  if (words.length === 0 && !deleted) return null;

  return (
    <section aria-label="Your words" className="flex flex-col gap-3">
      <div className="min-h-9 px-1 flex items-center justify-between gap-3">
        <h2 className="shrink-0 text-xs font-medium text-secondary">
          Your words <span className="ml-1 font-normal text-muted tabular-nums">{words.length}</span>
        </h2>
        {deleted && (
          <UndoNotice startedBy={deleted} onUndo={handleUndo} onEnd={() => setDeleted(null)}>
            Deleted <strong className="font-medium text-ink">{deleted.word}</strong>
          </UndoNotice>
        )}
      </div>

      {(words.length >= SEARCH_FROM || search) && (
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search"
            aria-label="Search your words"
            className="w-full h-10 pl-10 pr-9 bg-surface border border-line rounded-lg text-base sm:text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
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
      )}

      {found.length > 0 ? (
        <ul className="bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden shadow-card">
          {found.map(item => edited?.id === item.id ? (
            <li key={item.id} className="p-4 bg-canvas/40">
              <form
                onSubmit={handleSave}
                onKeyDown={e => { if (e.key === 'Escape') setEdited(null); }}
                className="flex flex-col gap-2.5"
              >
                <input
                  autoFocus
                  type="text"
                  value={edited.word}
                  onChange={e => setEdited({ ...edited, word: e.target.value })}
                  aria-label="Edit word"
                  placeholder="Word"
                  className={`${FIELD_CLASS} font-medium`}
                />
                <textarea
                  rows={2}
                  value={edited.notes}
                  onChange={e => setEdited({ ...edited, notes: e.target.value })}
                  aria-label="Edit meaning"
                  placeholder="Meaning (optional)"
                  className={`${FIELD_CLASS} resize-y`}
                />
                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={() => setEdited(null)} className={`${SMALL_BUTTON_CLASS} ${QUIET_CLASS}`}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!edited.word.trim()}
                    className={`${SMALL_BUTTON_CLASS} bg-accent hover:bg-accent-hover text-white`}
                  >
                    Save
                  </button>
                </div>
              </form>
            </li>
          ) : (
            <li key={item.id} className="flex items-center gap-3 pl-4 pr-2.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium text-ink tracking-[-0.01em] break-words">{item.word}</p>
                {item.notes && (
                  <p className="mt-0.5 text-[13px] text-secondary leading-snug whitespace-pre-wrap break-words">{item.notes}</p>
                )}
              </div>

              {toDelete === item.id ? (
                <div className="shrink-0 flex items-center gap-1.5">
                  <button type="button" onClick={() => setToDelete(null)} className={`${SMALL_BUTTON_CLASS} ${QUIET_CLASS}`}>
                    Cancel
                  </button>
                  <button type="button" onClick={() => handleDelete(item)} className={`${SMALL_BUTTON_CLASS} bg-danger hover:opacity-90 text-white`}>
                    Delete
                  </button>
                </div>
              ) : (
                <div className="shrink-0 flex items-center">
                  <span className="mr-1.5 text-xs text-muted">{whenOf(item, time)}</span>
                  <button
                    type="button"
                    onClick={() => setEdited({ id: item.id, word: item.word, notes: item.notes ?? '' })}
                    title="Edit word"
                    aria-label={`Edit ${item.word}`}
                    className={`p-2 rounded-md transition-colors ${QUIET_CLASS}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(item.id)}
                    title="Delete word"
                    aria-label={`Delete ${item.word}`}
                    className="p-2 rounded-md text-secondary hover:text-danger hover:bg-danger/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : search && (
        <p className="py-8 text-center text-sm text-secondary">No words match "{search.trim()}"</p>
      )}
    </section>
  );
}

/** Writing on the card above does not draw a long list again for each letter. */
export default memo(WordList);
