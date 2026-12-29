import type { ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

const TURN_MS = 420;

interface FlipCardProps {
  turned: boolean;
  front: ReactNode;
  back: ReactNode;
}

/** A card with two sides. It is as tall as the taller one, so turning it moves nothing around it. */
export default function FlipCard({ turned, front, back }: FlipCardProps) {
  const turnMs = useReducedMotion() ? 0 : TURN_MS;

  const side = (content: ReactNode, shown: boolean, rotation: string) => (
    <div
      className="card-side min-w-0 px-6 py-5 sm:px-8 sm:py-6 flex flex-col items-center text-center bg-surface border border-line rounded-2xl shadow-card"
      style={{
        transform: rotation,
        // The side that goes away is there until the end of the turn. The one that arrives can have the cursor at once.
        ...(!shown && { visibility: 'hidden', transition: `visibility 0s ${turnMs}ms` })
      }}
    >
      {content}
    </div>
  );

  return (
    <div className="grid grid-cols-1 h-full [perspective:1600px]">
      <div
        className="grid grid-cols-1 [transform-style:preserve-3d]"
        style={{ transform: `rotateY(${turned ? 180 : 0}deg)`, transition: `transform ${turnMs}ms cubic-bezier(0.4, 0.1, 0.2, 1)` }}
      >
        {side(front, !turned, 'rotateY(0deg)')}
        {side(back, turned, 'rotateY(180deg)')}
      </div>
    </div>
  );
}

interface CardBackProps {
  word: string;
  /** What `children` shows. A long one gets smaller letters. */
  meaning: string;
  children: ReactNode;
}

/** The back of a card: the word, small, and its meaning in the middle. */
export function CardBack({ word, meaning, children }: CardBackProps) {
  return (
    <>
      <h2 className="w-full min-h-8 px-8 flex items-center justify-center text-[15px] font-medium text-secondary">
        <span className="min-w-0 break-words">{word}</span>
      </h2>
      <div className={`w-full my-auto py-4 text-ink ${meaning.length > 80 ? 'text-base leading-relaxed' : 'text-xl leading-snug tracking-[-0.01em]'}`}>
        {children}
      </div>
      <div className="min-h-8" aria-hidden="true" />
    </>
  );
}
