import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Check, Plus } from 'lucide-react';
import { wordsRepo } from '../db/wordsRepository';
import { enrichWordImage, enrichWordPronunciation } from '../services/pronunciationService';
import { syncEngine } from '../services/syncEngine';
import Button from './Button';
import CardField from './CardField';
import FlipCard, { CardBack } from './FlipCard';
import type { WordItem } from '../types/word';

/** A card that was not added yet. */
export interface Draft {
  word: string;
  meaning: string;
}

export const EMPTY_DRAFT: Draft = { word: '', meaning: '' };

interface AddWordFormProps {
  userId: string;
  words: WordItem[] | undefined;
  draft: Draft;
  onDraftChange: (draft: Draft) => void;
}

const ADDED_MS = 1100;

/** The same card of the study screen, still to be written: the word on the front, its meaning on the back. */
export default function AddWordForm({ userId, words, draft, onDraftChange }: AddWordFormProps) {
  const [turned, setTurned] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);
  const wordRef = useRef<HTMLTextAreaElement>(null);
  const meaningRef = useRef<HTMLTextAreaElement>(null);

  const word = draft.word.trim();
  const isRepeated = words?.some(w => w.word.toLowerCase() === word.toLowerCase());
  const showAdded = Boolean(addedId && !word);

  useEffect(() => {
    if (!addedId) return;
    const timer = setTimeout(() => setAddedId(null), ADDED_MS);
    return () => clearTimeout(timer);
  }, [addedId]);

  const showSide = (side: 'word' | 'meaning') => {
    flushSync(() => setTurned(side === 'meaning')); // the field of the hidden side cannot have the cursor
    (side === 'word' ? wordRef : meaningRef).current?.focus({ preventScroll: true });
  };

  const save = async () => {
    if (!word) return showSide('word');
    const added = await wordsRepo.addWord(userId, word, draft.meaning);
    syncEngine.triggerDebouncedSync(userId);
    void enrichWordPronunciation(userId, added.id, added.word);
    void enrichWordImage(userId, added.id, added.word, added.notes);
    onDraftChange(EMPTY_DRAFT);
    setAddedId(added.id);
    showSide('word');
  };

  // Holding Enter does not go through the two sides at once.
  const handleWordKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onDraftChange(EMPTY_DRAFT);
    else if (e.key !== 'Enter' && (e.key !== 'Tab' || e.shiftKey || !word)) return;
    else if (word && !e.repeat) showSide('meaning');
    e.preventDefault();
  };

  const handleMeaningKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || (e.key === 'Tab' && e.shiftKey)) showSide('word');
    else if (e.key !== 'Enter' || e.shiftKey) return;
    else if (!e.repeat) save();
    e.preventDefault();
  };

  const keepCursor = (e: React.MouseEvent) => e.preventDefault(); // the keyboard of the phone stays open

  return (
    <div>
      <div
        onClick={() => (turned ? meaningRef : wordRef).current?.focus({ preventScroll: true })}
        className="grid grid-cols-1 min-h-[200px] sm:min-h-[260px] cursor-text"
      >
        <FlipCard
          turned={turned}
          front={
            <>
              <label htmlFor="add-word-input" className="sr-only">English word or phrase</label>
              <CardField
                id="add-word-input"
                ref={wordRef}
                autoFocus
                value={draft.word}
                onChange={text => onDraftChange({ ...draft, word: text.replace(/\n/g, ' ') })}
                onKeyDown={handleWordKeyDown}
                placeholder="English word or phrase"
                enterKeyHint="next"
                className="word-display my-auto font-semibold text-ink"
              />
              {isRepeated && (
                <p role="status" className="absolute bottom-4 inset-x-4 text-xs text-later">Already in your words.</p>
              )}
            </>
          }
          back={
            <CardBack word={word} meaning={draft.meaning}>
              <label htmlFor="add-note-input" className="sr-only">Meaning</label>
              <CardField
                id="add-note-input"
                ref={meaningRef}
                value={draft.meaning}
                onChange={meaning => onDraftChange({ ...draft, meaning })}
                onKeyDown={handleMeaningKeyDown}
                placeholder="Meaning (optional)"
                enterKeyHint="done"
              />
            </CardBack>
          }
        />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button className="h-12" onMouseDown={keepCursor} onClick={() => showSide(turned ? 'word' : 'meaning')}>
          Flip
        </Button>
        <Button look="main" className="h-12" disabled={!word && !showAdded} onMouseDown={keepCursor} onClick={save}>
          {showAdded ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showAdded ? 'Added' : 'Add word'}
        </Button>
      </div>

      <div className="mt-4 h-4 hidden sm:flex items-center justify-center gap-5 text-xs text-muted" aria-hidden="true">
        {turned ? (
          <>
            <span>Enter add</span>
            <span>Shift + Enter new line</span>
            <span>Esc flip back</span>
          </>
        ) : (
          <>
            <span>Enter flip</span>
            <span>Esc clear</span>
          </>
        )}
      </div>
    </div>
  );
}
