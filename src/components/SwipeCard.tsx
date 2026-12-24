import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import { Check, Pencil, RotateCcw } from 'lucide-react';
import type { WordItem } from '../types/word';

interface SwipeCardProps {
  card: WordItem;
  hasNext: boolean;
  revealed: boolean;
  exitDirection: 'up' | 'down' | null;
  onToggleReveal: () => void;
  onSwipeUp: () => void;
  onSwipeDown: () => void;
  onSaveNote: (id: string, word: string, notes: string) => Promise<void>;
}

export default function SwipeCard({
  card,
  hasNext,
  revealed,
  exitDirection,
  onToggleReveal,
  onSwipeUp,
  onSwipeDown,
  onSaveNote,
}: SwipeCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(card.notes ?? '');
  const [savingNote, setSavingNote] = useState(false);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const didDragRef = useRef(false);

  const y = useMotionValue(0);

  const gotItOpacity = useTransform(y, [-24, -90], [0, 1]);
  const againOpacity = useTransform(y, [24, 90], [0, 1]);
  const cardRotate = useTransform(y, [-220, 0, 220], prefersReducedMotion ? [0, 0, 0] : [-1.4, 0, 1.4]);
  const nextScale = useTransform(y, [-150, 0, 150], [0.99, 0.96, 0.99]);
  const nextY = useTransform(y, [-150, 0, 150], [2, 10, 2]);

  useEffect(() => {
    setNoteDraft(card.notes ?? '');
    setEditingNote(false);
  }, [card.id, card.notes]);

  useEffect(() => {
    if (editingNote) {
      noteInputRef.current?.focus();
      const len = noteInputRef.current?.value.length ?? 0;
      noteInputRef.current?.setSelectionRange(len, len);
    }
  }, [editingNote]);

  const handleDragStart = () => {
    didDragRef.current = true;
  };

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const offsetThreshold = 88;
    const velocityThreshold = 360;

    if (info.offset.y < -offsetThreshold || info.velocity.y < -velocityThreshold) {
      onSwipeUp();
    } else if (info.offset.y > offsetThreshold || info.velocity.y > velocityThreshold) {
      onSwipeDown();
    }

    setTimeout(() => {
      didDragRef.current = false;
    }, 60);
  };

  const handleCardClick = () => {
    if (didDragRef.current || editingNote) return;
    if (card.notes) onToggleReveal();
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNote(true);
    try {
      await onSaveNote(card.id, card.word, noteDraft);
      setEditingNote(false);
      if (noteDraft.trim() && !revealed) onToggleReveal();
    } finally {
      setSavingNote(false);
    }
  };

  const handleNoteKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      setNoteDraft(card.notes ?? '');
      setEditingNote(false);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleNoteSubmit(e);
    }
  };

  const exitAnimate =
    exitDirection === 'up'
      ? prefersReducedMotion
        ? { opacity: 0 }
        : { y: -420, opacity: 0, scale: 0.96 }
      : exitDirection === 'down'
      ? prefersReducedMotion
        ? { opacity: 0 }
        : { y: 420, opacity: 0, scale: 0.96 }
      : { y: 0, opacity: 1, scale: 1 };

  return (
    <div className="relative w-full max-w-[440px] h-[min(380px,48svh)] min-h-[260px] sm:h-[360px] select-none">
      {hasNext && (
        <motion.div
          aria-hidden="true"
          style={{ scale: nextScale, y: nextY }}
          className="absolute inset-x-2 inset-y-0 rounded-2xl bg-surface border border-line opacity-65 pointer-events-none"
        />
      )}

      <motion.div
        drag={editingNote || exitDirection !== null ? false : 'y'}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.72}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onClick={handleCardClick}
        style={{ y, rotate: cardRotate }}
        initial={prefersReducedMotion ? false : { y: 8, scale: 0.985 }}
        animate={exitAnimate}
        transition={
          prefersReducedMotion
            ? { duration: 0.14 }
            : { type: 'spring', bounce: 0, duration: exitDirection ? 0.24 : 0.34 }
        }
        className={`relative z-10 w-full h-full bg-surface border border-line rounded-2xl shadow-card px-6 py-6 sm:px-9 sm:py-8 flex flex-col justify-between items-center text-center touch-none overflow-hidden transition-shadow ${
          editingNote ? 'cursor-default' : card.notes ? 'cursor-pointer active:shadow-card-lifted' : 'cursor-grab active:cursor-grabbing active:shadow-card-lifted'
        }`}
      >
        {/* Drag feedback: Got it */}
        <motion.div
          style={{ opacity: gotItOpacity }}
          aria-hidden="true"
          className="absolute top-4 inset-x-0 flex justify-center pointer-events-none"
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-learned/10 text-learned border border-learned/25">
            <Check className="w-3.5 h-3.5" />
            Got it
          </span>
        </motion.div>

        {/* Drag feedback: Again */}
        <motion.div
          style={{ opacity: againOpacity }}
          aria-hidden="true"
          className="absolute bottom-4 inset-x-0 flex justify-center pointer-events-none"
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-later/10 text-later border border-later/25">
            <RotateCcw className="w-3.5 h-3.5" />
            Again
          </span>
        </motion.div>

        {/* Top subtle row: note edit control */}
        <div className="w-full flex items-center justify-end min-h-[28px]">
          {!editingNote && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                setEditingNote(true);
              }}
              title={card.notes ? 'Edit note' : 'Add note'}
              aria-label={card.notes ? 'Edit note' : 'Add note'}
              className="p-1.5 -mr-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Center word & active recall area */}
        <div className="w-full flex-1 flex flex-col items-center justify-center my-auto px-1">
          <h2 className="word-display font-semibold text-ink break-words max-w-full">
            {card.word}
          </h2>

          {editingNote ? (
            <form
              onSubmit={handleNoteSubmit}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-[320px] mt-5 flex flex-col gap-2.5 text-left"
            >
              <textarea
                ref={noteInputRef}
                rows={2}
                value={noteDraft}
                onChange={e => setNoteDraft(e.target.value)}
                onKeyDown={handleNoteKeyDown}
                placeholder="Meaning, translation, or context..."
                aria-label="Card note"
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-base sm:text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent resize-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNoteDraft(card.notes ?? '');
                    setEditingNote(false);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-secondary hover:text-ink hover:bg-subtle transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNote}
                  className="px-3 py-1 rounded-lg text-xs font-medium bg-accent hover:bg-accent-hover text-white disabled:opacity-50 transition-colors"
                >
                  Save note
                </button>
              </div>
            </form>
          ) : card.notes ? (
            <div className="w-full mt-5 min-h-[56px] flex flex-col items-center justify-start">
              <AnimatePresence mode="wait" initial={false}>
                {revealed ? (
                  <motion.div
                    key="note-shown"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="flex flex-col items-center w-full"
                  >
                    <div className="w-10 h-px bg-line mb-3.5" aria-hidden="true" />
                    <p className="text-[15px] sm:text-base leading-relaxed text-secondary max-w-[32ch] whitespace-pre-wrap break-words">
                      {card.notes}
                    </p>
                  </motion.div>
                ) : (
                  <motion.button
                    key="note-hidden"
                    type="button"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    onClick={e => {
                      e.stopPropagation();
                      onToggleReveal();
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium text-secondary bg-subtle/80 hover:bg-subtle hover:text-ink transition-colors"
                  >
                    <span>Show note</span>
                    <span className="hidden sm:inline text-[11px] text-muted">Space</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <div className="mt-5 min-h-[32px] flex items-center">
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setEditingNote(true);
                }}
                className="text-xs text-muted hover:text-secondary transition-colors"
              >
                Add a note
              </button>
            </div>
          )}
        </div>

        {/* Bottom spacer matching top row for optical centering */}
        <div className="w-full min-h-[20px]" aria-hidden="true" />
      </motion.div>
    </div>
  );
}
