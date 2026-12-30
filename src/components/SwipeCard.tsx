import { useEffect, useRef, useState } from 'react';
import {
  motion,
  useIsPresent,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import { Check, Pencil, Plus, RotateCcw, Volume2, X } from 'lucide-react';
import { ipaToPortuguese, speakWord } from '../lib/pronunciation';
import CardField from './CardField';
import FlipCard, { CardBack } from './FlipCard';
import type { WordItem } from '../types/word';

interface SwipeCardProps {
  word: WordItem;
  hasNext: boolean;
  turned: boolean;
  /** Where it goes when it leaves. Without an answer, it only fades. */
  exit?: 'up' | 'down';
  onTurn: () => void;
  onAnswer: (remembered: boolean) => void;
  onSaveMeaning: (meaning: string) => void;
  onHideImage: () => void;
}

/** A meaning this long can be taller than the screen: a finger on the card then scrolls the page. */
const LONG_MEANING = 240;

export default function SwipeCard({ word, hasNext, turned, exit, onTurn, onAnswer, onSaveMeaning, onHideImage }: SwipeCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const isPresent = useIsPresent();
  const meaning = word.notes ?? '';
  const ptGuide = ipaToPortuguese(word.phonetic);
  const [speaking, setSpeaking] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  useEffect(() => {
    setImageBroken(false);
  }, [word.image_url]);

  const handleSpeak = async () => {
    setSpeaking(true);
    try {
      await speakWord(word.word, word.audio_url);
    } finally {
      setSpeaking(false);
    }
  };

  /** The meaning while it is being written. Leaving the field saves it. */
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const cancelledRef = useRef(false);
  /** This press dragged the card, or left the field. It does not turn the card. */
  const pressDoneRef = useRef(false);

  const y = useMotionValue(0);
  const gotItOpacity = useTransform(y, [-24, -90], [0, 1]);
  const againOpacity = useTransform(y, [24, 90], [0, 1]);
  const rotate = useTransform(y, [-220, 0, 220], prefersReducedMotion ? [0, 0, 0] : [-1.4, 0, 1.4]);
  const nextScale = useTransform(y, [-150, 0, 150], [0.99, 0.96, 0.99]);
  const nextY = useTransform(y, [-150, 0, 150], [2, 10, 2]);

  useEffect(() => {
    const field = fieldRef.current;
    if (!editing || !field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, [editing]);

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, { offset, velocity }: PanInfo) => {
    if (offset.y < -88 || velocity.y < -360) onAnswer(true);
    else if (offset.y > 88 || velocity.y > 360) onAnswer(false);
  };

  const handleFieldKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') cancelledRef.current = true;
    else if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    e.currentTarget.blur();
  };

  const handleFieldBlur = () => {
    if (!cancelledRef.current && draft !== null && draft.trim() !== meaning) onSaveMeaning(draft);
    cancelledRef.current = false;
    setDraft(null);
  };

  const editLabel = editing ? 'Save meaning' : 'Edit meaning';

  return (
    <div className={`relative [grid-area:1/1] grid grid-cols-1 min-w-0 ${isPresent ? 'z-10' : 'z-20 pointer-events-none'}`} aria-hidden={!isPresent}>
      {hasNext && isPresent && (
        <motion.div
          aria-hidden="true"
          style={{ scale: nextScale, y: nextY }}
          className="absolute inset-x-2 inset-y-0 rounded-2xl bg-surface border border-line opacity-65 pointer-events-none"
        />
      )}

      <motion.div
        drag={isPresent && !editing && meaning.length < LONG_MEANING ? 'y' : false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.72}
        onPointerDownCapture={() => { pressDoneRef.current = editing; }}
        onDragStart={() => { pressDoneRef.current = true; }}
        onDragEnd={handleDragEnd}
        onClick={() => { if (!pressDoneRef.current) onTurn(); }}
        style={{ y, rotate }}
        initial={prefersReducedMotion ? false : { y: 8, scale: 0.985 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={prefersReducedMotion || !exit
          ? { opacity: 0, transition: { duration: 0.14 } }
          : { y: exit === 'up' ? -420 : 420, opacity: 0, scale: 0.96, transition: { type: 'spring', bounce: 0, duration: 0.26 } }}
        transition={{ type: 'spring', bounce: 0, duration: 0.34 }}
        className={`relative min-w-0 ${editing ? '' : 'select-none cursor-pointer'}`}
      >
        <FlipCard
          turned={turned}
          front={
            <>
              <button
                type="button"
                onPointerDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation();
                  void handleSpeak();
                }}
                title="Listen"
                aria-label={`Listen to ${word.word}`}
                className={`absolute top-3.5 right-3.5 sm:top-4 sm:right-4 w-9 h-9 rounded-lg flex items-center justify-center bg-canvas border border-line text-accent hover:bg-subtle active:scale-95 transition ${
                  speaking ? 'opacity-70' : ''
                }`}
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <div className="my-auto max-w-full flex flex-col items-center">
                <h2 className="word-display max-w-full font-semibold text-ink break-words">{word.word}</h2>
                {word.phonetic && (
                  <div className="mt-2.5 flex flex-col items-center gap-0.5">
                    <span className="text-[13px] font-medium text-secondary">{word.phonetic}</span>
                    {ptGuide && <span className="text-[13px] italic text-muted">{ptGuide}</span>}
                  </div>
                )}
              </div>
            </>
          }
          back={
            <>
              <CardBack word={word.word} meaning={draft ?? meaning}>
                {!editing && word.image_url && !imageBroken && (
                  <div className="relative inline-flex mb-3 group">
                    <img
                      src={word.image_url}
                      alt={word.word}
                      loading="lazy"
                      onError={() => setImageBroken(true)}
                      className="w-28 h-[88px] object-cover rounded-xl border border-line bg-canvas"
                    />
                    <button
                      type="button"
                      onPointerDown={e => e.stopPropagation()}
                      onClick={e => {
                        e.stopPropagation();
                        onHideImage();
                      }}
                      title="Hide image"
                      aria-label="Hide image"
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-surface border border-line text-muted hover:text-ink shadow-sm flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {editing ? (
                  <CardField
                    ref={fieldRef}
                    value={draft}
                    onChange={setDraft}
                    onKeyDown={handleFieldKeyDown}
                    onBlur={handleFieldBlur}
                    aria-label="Meaning"
                    placeholder="Meaning"
                    enterKeyHint="done"
                  />
                ) : meaning ? (
                  <p className="whitespace-pre-wrap break-words">{meaning}</p>
                ) : (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      setDraft('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm tracking-normal text-muted hover:text-ink hover:bg-subtle transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add meaning
                  </button>
                )}
              </CardBack>
              {(meaning || editing) && (
                <button
                  type="button"
                  onMouseDown={e => e.preventDefault()} // the field keeps the cursor, and the click below saves it
                  onClick={e => {
                    e.stopPropagation();
                    if (editing) fieldRef.current?.blur();
                    else setDraft(meaning);
                  }}
                  title={editLabel}
                  aria-label={editLabel}
                  className={`absolute top-3.5 right-3.5 sm:top-4 sm:right-4 p-2.5 rounded-md transition-colors ${
                    editing ? 'text-accent hover:bg-accent/10' : 'text-muted hover:text-ink hover:bg-subtle'
                  }`}
                >
                  {editing ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                </button>
              )}
            </>
          }
        />

        <motion.div style={{ opacity: gotItOpacity }} aria-hidden="true" className="absolute top-4 inset-x-0 flex justify-center pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium bg-[#e8f2ec] text-accent border border-accent/25">
            <Check className="w-3.5 h-3.5" />
            Got it
          </span>
        </motion.div>
        <motion.div style={{ opacity: againOpacity }} aria-hidden="true" className="absolute bottom-4 inset-x-0 flex justify-center pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium bg-[#f8eee6] text-later border border-later/25">
            <RotateCcw className="w-3.5 h-3.5" />
            Again
          </span>
        </motion.div>
      </motion.div>
    </div>
  );
}
