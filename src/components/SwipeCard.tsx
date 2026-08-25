import React, { useState } from 'react';
import { motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { ArrowUp, ArrowDown, Check, Clock } from 'lucide-react';
import type { WordItem } from '../types/word';

interface SwipeCardProps {
  card: WordItem;
  onSwipeUp: () => void;
  onSwipeDown: () => void;
}

export default function SwipeCard({ card, onSwipeUp, onSwipeDown }: SwipeCardProps) {
  const [exitDirection, setExitDirection] = useState<'up' | 'down' | null>(null);
  const y = useMotionValue(0);

  // Opacity transforms for badges based on vertical drag
  const masteredOpacity = useTransform(y, [0, -80], [0, 1]);
  const laterOpacity = useTransform(y, [0, 80], [0, 1]);
  const cardScale = useTransform(y, [-150, 0, 150], [0.95, 1, 0.95]);

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const offsetThreshold = 100;
    const velocityThreshold = 400;

    if (info.offset.y < -offsetThreshold || info.velocity.y < -velocityThreshold) {
      setExitDirection('up');
      onSwipeUp();
    } else if (info.offset.y > offsetThreshold || info.velocity.y > velocityThreshold) {
      setExitDirection('down');
      onSwipeDown();
    }
  };

  return (
    <div className="relative w-full max-w-sm aspect-[3/4] max-h-[440px] select-none touch-none">
      <motion.div
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.8}
        onDragEnd={handleDragEnd}
        style={{ y, scale: cardScale }}
        animate={
          exitDirection === 'up'
            ? { y: -600, opacity: 0 }
            : exitDirection === 'down'
            ? { y: 600, opacity: 0 }
            : { y: 0, opacity: 1 }
        }
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
        className="w-full h-full bg-gradient-to-b from-slate-800 to-slate-900 border-2 border-slate-700/80 rounded-3xl p-8 shadow-2xl flex flex-col justify-between items-center text-center cursor-grab active:cursor-grabbing relative overflow-hidden"
      >
        {/* Swipe Up Badge (Mastered) */}
        <motion.div
          style={{ opacity: masteredOpacity }}
          className="absolute top-6 left-1/2 -translate-x-1/2 bg-emerald-500/20 border border-emerald-400 text-emerald-300 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-lg pointer-events-none"
        >
          <Check className="w-4 h-4" /> LEARNED / MASTER
        </motion.div>

        {/* Swipe Down Badge (Learn Later) */}
        <motion.div
          style={{ opacity: laterOpacity }}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-amber-500/20 border border-amber-400 text-amber-300 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-lg pointer-events-none"
        >
          <Clock className="w-4 h-4" /> LEARN LATER
        </motion.div>

        <div className="w-full flex justify-end">
          <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">
            Deckly Card
          </span>
        </div>

        {/* Word and Notes */}
        <div className="flex flex-col items-center gap-3 my-auto">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight break-words max-w-full">
            {card.word}
          </h2>
          {card.notes && (
            <p className="text-sm sm:text-base text-slate-400 italic max-w-xs">
              "{card.notes}"
            </p>
          )}
        </div>

        {/* Micro gesture hints */}
        <div className="flex items-center justify-between w-full text-[11px] text-slate-500 font-medium">
          <span className="flex items-center gap-1">
            <ArrowUp className="w-3 h-3 text-emerald-400" /> Swipe up to learn
          </span>
          <span className="flex items-center gap-1">
            <ArrowDown className="w-3 h-3 text-amber-400" /> Swipe down later
          </span>
        </div>
      </motion.div>
    </div>
  );
}
