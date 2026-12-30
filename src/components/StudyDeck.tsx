import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Check, Plus } from 'lucide-react';
import { wordsRepo } from '../db/wordsRepository';
import { answer, nextReview, pickWord, scheduleOf, waitOf, wordsForToday } from '../lib/schedule';
import { now } from '../lib/serverClock';
import { enrichWordImage, enrichWordPronunciation } from '../services/pronunciationService';
import { syncEngine } from '../services/syncEngine';
import Button from './Button';
import SwipeCard from './SwipeCard';
import UndoNotice from './UndoNotice';
import type { WordItem } from '../types/word';

interface StudyDeckProps {
  userId: string;
  /** undefined: still reading them from the device. */
  words: WordItem[] | undefined;
  time: number;
  onNavigateToAdd: () => void;
}

/** The card on the screen. */
interface Shown {
  id: string;
  key: string;
  /** Drawn once for each card, so that the wait written on the button is the one that it gives. */
  chance: number;
  turned: boolean;
  exit?: 'up' | 'down';
}

/** One word waiting for one answer. After the answer, the same word is another card. */
const keyOf = (word: WordItem) => `${word.id} ${scheduleOf(word).due_at}`;

export default function StudyDeck({ userId, words, time, onNavigateToAdd }: StudyDeckProps) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [lastAnswer, setLastAnswer] = useState<{ word: WordItem; wait: string } | null>(null);
  const undoneKeyRef = useRef<string | null>(null);

  const today = wordsForToday(words ?? [], time);
  const card = today.find(w => keyOf(w) === shown?.key);

  // The words decide the card: when this one was answered, here or on another device, the next one takes its place.
  useLayoutEffect(() => {
    if (!words) return;
    const undone = words.find(w => keyOf(w) === undoneKeyRef.current);
    if (card && !undone) return;
    if (undone) undoneKeyRef.current = null;
    const next = undone ?? pickWord(words, now(), shown?.id);
    setShown(next ? { id: next.id, key: keyOf(next), chance: Math.random(), turned: false } : null);
  }, [words, time, card]);

  // Fill in IPA + dictionary audio automatically for words added offline or before this feature existed.
  useEffect(() => {
    if (!card || card.phonetic || card.audio_url) return;
    void enrichWordPronunciation(userId, card.id, card.word);
  }, [userId, card?.id, card?.word, card?.phonetic, card?.audio_url]);

  // Fill in a free reference photo automatically when not yet looked up ('' means user hid it).
  useEffect(() => {
    if (!card || card.image_url !== undefined && card.image_url !== null) return;
    void enrichWordImage(userId, card.id, card.word, card.notes);
  }, [userId, card?.id, card?.word, card?.notes, card?.image_url]);

  const turn = () => setShown(s => s && { ...s, turned: !s.turned });

  const handleAnswer = async (remembered: boolean) => {
    if (!card || !shown || shown.exit) return;
    const schedule = answer(card, remembered, now(), shown.chance);
    setShown({ ...shown, exit: remembered ? 'up' : 'down' });
    setLastAnswer({ word: card, wait: waitOf(schedule) });
    await wordsRepo.saveSchedule(card.id, schedule);
    syncEngine.triggerDebouncedSync(userId);
  };

  const handleUndo = async () => {
    if (!lastAnswer) return;
    const { word } = lastAnswer;
    setLastAnswer(null);
    undoneKeyRef.current = keyOf(word);
    await wordsRepo.saveSchedule(word.id, scheduleOf(word));
    syncEngine.triggerDebouncedSync(userId);
  };

  const handleSaveMeaning = async (word: WordItem, meaning: string) => {
    await wordsRepo.updateWord(word.id, word.word, meaning);
    syncEngine.triggerDebouncedSync(userId);
    if (word.image_url !== '') {
      void enrichWordImage(userId, word.id, word.word, meaning, true);
    }
  };

  const handleHideImage = async (word: WordItem) => {
    await wordsRepo.clearImage(word.id);
    syncEngine.triggerDebouncedSync(userId);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea') || document.querySelector('[role="dialog"]')) return;

      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() !== 'z' || !lastAnswer) return;
        e.preventDefault();
        handleUndo();
      } else if (!card || !shown || e.repeat) {
        return;
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleAnswer(e.key === 'ArrowUp');
      } else if (e.key === ' ' || e.key === 'Enter') {
        // A button with the focus does its own work, except the tab of this page, which keeps the focus after a click.
        const button = target.closest('button');
        if (button && !button.hasAttribute('aria-current')) return;
        button?.blur();
        e.preventDefault();
        if (shown.turned) handleAnswer(true);
        else turn();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const answerButton = (remembered: boolean, label: string, icon: ReactNode) => card && shown && (
    <Button look={remembered ? 'main' : 'plain'} className="h-14 flex-col !gap-0.5" onClick={() => handleAnswer(remembered)}>
      <span className="inline-flex items-center gap-1.5">{icon}{label}</span>
      <span className={`text-xs font-normal tabular-nums ${remembered ? 'text-white/85' : 'text-muted'}`}>
        {waitOf(answer(card, remembered, time, shown.chance))}
      </span>
    </Button>
  );

  return (
    <div className="w-full max-w-[472px] mx-auto px-4 pt-4 pb-20 sm:pt-8 sm:pb-12 flex-1 flex flex-col justify-center">
      <p className="h-4 mb-4 px-1 text-xs font-medium text-secondary tabular-nums">
        {today.length > 0 && `${today.length} ${today.length === 1 ? 'card' : 'cards'} to review`}
      </p>

      <div className="grid grid-cols-1 min-h-[max(260px,min(380px,46svh))] sm:min-h-[360px]">
        <AnimatePresence>
          {card && shown ? (
            <SwipeCard
              key={shown.key}
              word={card}
              hasNext={today.length > 1}
              turned={shown.turned}
              exit={shown.exit}
              onTurn={turn}
              onAnswer={handleAnswer}
              onSaveMeaning={meaning => handleSaveMeaning(card, meaning)}
              onHideImage={() => handleHideImage(card)}
            />
          ) : words && today.length === 0 && (
            <motion.div
              key="finished"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="[grid-area:1/1] flex flex-col items-center justify-center text-center"
            >
              <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center text-accent mb-5">
                <Check className="w-5 h-5" strokeWidth={2.25} />
              </div>
              <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink">Just Do It.</h1>
              {words.length > 0 && <p className="mt-1.5 text-sm text-secondary">Next review {nextReview(words, time)}</p>}
              <Button look="main" className="mt-6 h-11 px-4" onClick={onNavigateToAdd}>
                <Plus className="w-4 h-4" />
                Add words
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-6 h-14 grid grid-cols-2 gap-3">
        {shown?.turned ? (
          <>
            {answerButton(false, 'Again', <ArrowDown className="w-4 h-4 text-later" />)}
            {answerButton(true, 'Got it', <ArrowUp className="w-4 h-4" />)}
          </>
        ) : card && (
          <Button look="main" className="h-14 col-span-2" onClick={turn}>Show answer</Button>
        )}
      </div>

      <div className="mt-4 min-h-9 flex items-center justify-center">
        {lastAnswer ? (
          <UndoNotice onUndo={handleUndo} onEnd={() => setLastAnswer(null)} startedBy={lastAnswer}>
            <strong className="font-medium text-ink">{lastAnswer.word.word}</strong> comes back in {lastAnswer.wait}
          </UndoNotice>
        ) : card && (
          <div className="hidden sm:flex items-center gap-5 text-xs text-muted">
            <span>Space {shown?.turned ? 'got it' : 'show answer'}</span>
            <span>↓ again</span>
            <span>↑ got it</span>
          </div>
        )}
      </div>
    </div>
  );
}
