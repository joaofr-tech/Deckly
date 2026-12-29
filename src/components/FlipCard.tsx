import { useEffect, useRef, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

const STIFFNESS = 190;
const DAMPING = 23;
const HIDE_DELAY_MS = 550;
const RAD = Math.PI / 180;

interface FlipCardProps {
  turned: boolean;
  front: ReactNode;
  back: ReactNode;
}

/** A card with two sides that lifts, turns, and settles back onto the table with a matching shadow. */
export default function FlipCard({ turned, front, back }: FlipCardProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const cardRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ p: turned ? 1 : 0, vel: 0, frame: 0 });

  useEffect(() => {
    const target = turned ? 1 : 0;
    const state = stateRef.current;
    cancelAnimationFrame(state.frame);

    const paint = (p: number) => {
      const s = Math.sin(Math.PI * p);
      const ang = 180 * p;
      const c = Math.cos(ang * RAD);
      const sa = Math.sin(ang * RAD);
      const lift = Math.max(0, s);

      if (cardRef.current) {
        cardRef.current.style.transform = s === 0
          ? `rotateY(${ang}deg)`
          : `translateY(${-6 * s}px) translateZ(${36 * s}px) rotateX(${7 * s}deg) rotateZ(${-2.5 * s}deg) rotateY(${ang}deg)`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `scaleX(${c})`;
        shadowRef.current.style.setProperty('--card-lift', String(lift));
      }

      const light = c - sa * 0.45;
      const shade = Math.min(0.12, Math.max(0, (1 - (c > 0 ? light : -light)) * 0.12));
      frontRef.current?.style.setProperty('--card-shade', c > 0 ? String(shade) : '0');
      backRef.current?.style.setProperty('--card-shade', c > 0 ? '0' : String(shade));
    };

    if (reducedMotion || (Math.abs(state.p - target) < 0.001 && Math.abs(state.vel) < 0.02)) {
      state.p = target;
      state.vel = 0;
      paint(target);
      return;
    }

    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(40, Math.max(0, now - last));
      last = now;
      for (let i = 0; i < 8; i++) {
        state.vel += (-STIFFNESS * (state.p - target) - DAMPING * state.vel) * (dt / 8000);
        state.p += state.vel * (dt / 8000);
      }
      const done = Math.abs(state.p - target) < 0.001 && Math.abs(state.vel) < 0.02;
      if (done) {
        state.p = target;
        state.vel = 0;
      }
      paint(state.p);
      if (!done) state.frame = requestAnimationFrame(step);
    };
    state.frame = requestAnimationFrame(step);

    return () => cancelAnimationFrame(state.frame);
  }, [turned, reducedMotion]);

  const hideDelay = reducedMotion ? 0 : HIDE_DELAY_MS;

  const side = (content: ReactNode, shown: boolean, rotation: string, ref: React.RefObject<HTMLDivElement | null>) => (
    <div
      ref={ref}
      className="card-side min-w-0 px-6 py-5 sm:px-8 sm:py-6 flex flex-col items-center text-center bg-surface border border-line rounded-2xl"
      style={{
        transform: rotation,
        // The side that goes away stays until the turn finishes; the arriving side can take focus at once.
        ...(!shown && { visibility: 'hidden', transition: `visibility 0s ${hideDelay}ms` })
      }}
    >
      {content}
    </div>
  );

  return (
    <div className="relative grid grid-cols-1 h-full [perspective:1600px]">
      <div ref={shadowRef} className="card-table-shadow" aria-hidden="true" />
      <div
        ref={cardRef}
        className="grid grid-cols-1 [transform-style:preserve-3d]"
        style={{ transform: `rotateY(${turned ? 180 : 0}deg)` }}
      >
        {side(front, !turned, 'rotateY(0deg)', frontRef)}
        {side(back, turned, 'rotateY(180deg)', backRef)}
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
