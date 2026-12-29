import { describe, expect, it } from 'vitest';
import type { Schedule, WordItem } from '../../types/word';
import { answer, nextReview, pickWord, scheduleOf, waitOf, whenOf, wordsForToday } from '../schedule';

/** A day of January 2026 in this computer's time zone. The 5th is a Monday. */
const jan = (day: number, hour = 10, minute = 0) => new Date(2026, 0, day, hour, minute).getTime();
const iso = (time: number) => new Date(time).toISOString();

const word = (fields: Partial<WordItem> = {}): WordItem => ({
  id: 'w', user_id: 'u', word: 'candid', status: 'active', is_deleted: false,
  created_at: iso(jan(1)), updated_at: iso(jan(1)), ...fields
});
/** A word past its short steps, that comes back on this day of January. */
const inReview = (day: number, interval_days: number, ease = 2.5, fields: Partial<WordItem> = {}) =>
  word({ due_at: iso(jan(day, 4)), interval_days, ease, step: null, ...fields });

const LOWEST = 0;
const HIGHEST = 0.999;
/** The shortest and the longest interval that an answer can give. */
const range = (item: WordItem, time: number) =>
  [LOWEST, HIGHEST].map(chance => answer(item, true, time, chance).interval_days);

describe('the answers of the first day', () => {
  it('remembered once: goes straight to tomorrow without repeating today', () => {
    const first = answer(word(), true, jan(5), LOWEST);
    expect(first).toEqual({ due_at: iso(jan(6, 4)), interval_days: 1, ease: 2.5, step: null });
  });

  it('forgotten: 1 minute, then tomorrow once remembered, without making the word harder', () => {
    const forgotten = { due_at: iso(jan(5, 10, 1)), interval_days: 0, ease: 2.5, step: 0 };
    expect(answer(word(), false, jan(5), LOWEST)).toEqual(forgotten);
    expect(answer(word(forgotten), false, jan(5), LOWEST)).toEqual(forgotten);

    const remembered = answer(word(forgotten), true, jan(5, 10, 1), LOWEST);
    expect(remembered).toEqual({ due_at: iso(jan(6, 4)), interval_days: 1, ease: 2.5, step: null });
  });

  it('still handles a word saved in the old two-step learning queue (step 1)', () => {
    const legacy = word({ due_at: iso(jan(5, 10, 10)), interval_days: 0, ease: 2.5, step: 1 });
    expect(scheduleOf(legacy).step).toBe(0);
    expect(answer(legacy, true, jan(5, 10, 10), LOWEST)).toEqual({ due_at: iso(jan(6, 4)), interval_days: 1, ease: 2.5, step: null });
    expect(answer(legacy, false, jan(5, 10, 10), LOWEST)).toEqual({ due_at: iso(jan(5, 10, 11)), interval_days: 0, ease: 2.5, step: 0 });
  });

  it('a night that goes past midnight still belongs to the day before', () => {
    const fresh = word();
    expect(answer(fresh, true, jan(6, 1, 30), LOWEST).due_at).toBe(iso(jan(6, 4)));
    expect(answer(fresh, true, jan(6, 4, 30), LOWEST).due_at).toBe(iso(jan(7, 4)));
  });
});

describe('a review', () => {
  it('remembered: the interval grows by the ease, with a small variation', () => {
    expect(range(inReview(6, 1), jan(6))).toEqual([3, 4]);
    expect(range(inReview(6, 3), jan(6))).toEqual([6, 9]); // 7.5
    expect(range(inReview(6, 8), jan(6))).toEqual([17, 23]); // 20
    expect(range(inReview(6, 20), jan(6))).toEqual([46, 54]); // 50
    expect(answer(inReview(6, 3), true, jan(6), LOWEST)).toEqual({ due_at: iso(jan(12, 4)), interval_days: 6, ease: 2.5, step: null });
  });

  it('remembered after a delay: half of the delay counts', () => {
    expect(range(inReview(6, 4), jan(6))).toEqual([8, 12]); // 4 × 2.5
    expect(range(inReview(6, 4), jan(12))).toEqual([15, 20]); // (4 + 6 / 2) × 2.5
  });

  it('forgotten: back in 10 minutes, then tomorrow, and it grows more slowly from then on', () => {
    const forgotten = answer(inReview(6, 20), false, jan(6), LOWEST);
    expect(forgotten).toEqual({ due_at: iso(jan(6, 10, 10)), interval_days: 1, ease: 2.3, step: 0 });

    const again = answer(word(forgotten), false, jan(6, 10, 10), LOWEST);
    expect(again).toEqual({ due_at: iso(jan(6, 10, 20)), interval_days: 1, ease: 2.3, step: 0 });

    const learned = answer(word(again), true, jan(6, 10, 20), LOWEST);
    expect(learned).toEqual({ due_at: iso(jan(7, 4)), interval_days: 1, ease: 2.3, step: null });
  });

  it('keeps growing even for the hardest words, and never passes 100 years', () => {
    expect(answer(inReview(6, 20, 1.4), false, jan(6), LOWEST).ease).toBe(1.3);
    expect(answer(inReview(6, 20, 1.3), false, jan(6), LOWEST).ease).toBe(1.3);
    expect(range(inReview(6, 1, 1.3), jan(6))).toEqual([3, 4]);
    expect(answer(inReview(6, 36_000), true, jan(6), HIGHEST).interval_days).toBe(36_500);
  });
});

describe('words saved before schedules existed', () => {
  it('an active one is new', () => {
    expect(scheduleOf(word())).toEqual({ due_at: null, interval_days: 0, ease: 2.5, step: 0 });
    expect(scheduleOf(word({ due_at: null, interval_days: null, ease: null, step: null }))).toEqual(scheduleOf(word()));
  });

  it('a mastered one comes back 4 days after it was marked', () => {
    const mastered = word({ status: 'mastered', updated_at: iso(jan(5)) });
    expect(scheduleOf(mastered)).toEqual({ due_at: iso(jan(9, 4)), interval_days: 4, ease: 2.5, step: null });
  });
});

describe('the words of the day', () => {
  const NOW = jan(8);
  const added = (id: string, day: number) => word({ id, created_at: iso(jan(day)) });
  const waiting = (id: string, due: number) => word({ id, due_at: iso(due), interval_days: 0, ease: 2.5, step: 0 });
  const review = (id: string, day: number) => inReview(day, 3, 2.5, { id });
  const ids = (words: WordItem[]) => words.map(w => w.id);

  it('are the new ones, the ones in the short steps, and the reviews whose day has come', () => {
    const words = [added('new', 8), waiting('in a minute', NOW + 60_000), review('late', 6), review('today', 8), review('tomorrow', 9)];
    expect(ids(wordsForToday(words, NOW))).toEqual(['new', 'in a minute', 'late', 'today']);
    expect(ids(wordsForToday(words, jan(9, 3, 59)))).not.toContain('tomorrow');
    expect(ids(wordsForToday(words, jan(9, 4)))).toContain('tomorrow');
  });

  /** Answers of the draw, one after the other. */
  const draws = (...values: number[]) => () => values.shift()!;

  it('start with the one whose short wait ended first', () => {
    const words = [added('new', 1), review('late', 6), waiting('b', NOW - 1000), waiting('a', NOW - 2000)];
    expect(pickWord(words, NOW)?.id).toBe('a');
  });

  it('mix reviews, the most delayed day first, with new words, the oldest first', () => {
    const words = [waiting('soon', NOW + 1000), added('second', 7), added('first', 6), review('today', 8), review('late 1', 6), review('late 2', 6)];
    expect(pickWord(words, NOW, undefined, draws(0.39))?.id).toBe('first'); // 2 of the 5 are new
    expect(pickWord(words, NOW, undefined, draws(0.41, 0))?.id).toBe('late 1');
    expect(pickWord(words, NOW, undefined, draws(0.99, 0.99))?.id).toBe('late 2');
  });

  it('bring a word before its short wait ends only when nothing else is left', () => {
    expect(pickWord([waiting('later', NOW + 5000), waiting('soon', NOW + 1000)], NOW)?.id).toBe('soon');
    expect(pickWord([waiting('soon', NOW + 1000), review('tomorrow', 9)], NOW)?.id).toBe('soon');
    expect(pickWord([review('tomorrow', 9)], NOW)).toBeUndefined();
  });

  it('do not repeat the word just answered while there is another one', () => {
    expect(pickWord([waiting('a', NOW - 1000), waiting('b', NOW + 1000)], NOW, 'a')?.id).toBe('b');
    expect(pickWord([waiting('a', NOW - 1000), review('tomorrow', 9)], NOW, 'a')?.id).toBe('a');
  });

  it('say when the next one comes', () => {
    expect(nextReview([], NOW)).toBeNull();
    expect(nextReview([review('b', 11), review('a', 9)], NOW)).toBe('tomorrow');
    expect(nextReview([review('b', 11)], NOW)).toBe('in 3 days');
  });
});

it('writes the waits', () => {
  const days = (interval_days: number): Schedule => ({ due_at: null, interval_days, ease: 2.5, step: null });
  expect([1, 3, 30, 45, 61, 364, 365, 548].map(n => waitOf(days(n)))).toEqual(
    ['1 day', '3 days', '30 days', '1.5 months', '2 months', '12 months', '1 year', '1.5 years']);
  expect(waitOf(answer(word(), false, jan(5), LOWEST))).toBe('1 min');
  expect(waitOf(answer(word(), true, jan(5), LOWEST))).toBe('1 day');
  expect(waitOf(answer(inReview(6, 20), false, jan(6), LOWEST))).toBe('10 min');

  expect(whenOf(word(), jan(5))).toBe('new');
  expect([5, 6, 7, 8, 60].map(day => whenOf(inReview(day, 3), jan(6)))).toEqual(
    ['today', 'today', 'tomorrow', 'in 2 days', 'in 1.8 months']);
});
