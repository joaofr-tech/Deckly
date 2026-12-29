import type { Schedule, WordItem } from '../types/word';

// When a word comes back. The rule is Anki's, with its default settings and two of its four buttons:
// "Again" and "Good", which is "Got it" here. https://docs.ankiweb.net/deck-options.html

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Minutes before a forgotten word comes back in the same session. New words graduate to tomorrow on the first "Got it". */
const LEARNING_STEPS = [1];
const RELEARNING_STEPS = [10];
/** Days until the review that follows the last step. */
const FIRST_INTERVAL = 1;
const LONGEST_INTERVAL = 36_500;

const STARTING_EASE = 2.5;
const LOWEST_EASE = 1.3;
/** What a word loses each time it is forgotten. */
const EASE_LOSS = 0.2;
/** Anki has a "Hard" button that multiplies the interval by this. "Good" always waits longer than it. */
const HARD_FACTOR = 1.2;

/** A word marked as mastered in the first version of the app: the interval of Anki's "Easy" for a new word. */
const MASTERED_INTERVAL = 4;

/** A night of study that goes past midnight still belongs to the day before. */
const DAY_STARTS_AT_HOUR = 4;

/** The number of a day of study, in this device's time zone. */
function dayOf(time: number): number {
  const date = new Date(time);
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
  return date.getHours() < DAY_STARTS_AT_HOUR ? day - 1 : day;
}

function startOf(day: number): number {
  const date = new Date(day * DAY);
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), DAY_STARTS_AT_HOUR).getTime();
}

const stepsOf = (interval_days: number) => (interval_days === 0 ? LEARNING_STEPS : RELEARNING_STEPS);

const inMinutes = (step: number, interval_days: number, ease: number, time: number): Schedule => ({
  due_at: new Date(time + stepsOf(interval_days)[step] * MINUTE).toISOString(), interval_days, ease, step
});

const inDays = (interval_days: number, ease: number, time: number): Schedule => ({
  due_at: new Date(startOf(dayOf(time) + interval_days)).toISOString(), interval_days, ease, step: null
});

/** The schedule of any word, also of those saved before schedules existed. */
export function scheduleOf(word: WordItem): Schedule {
  if (word.status === 'mastered') return inDays(MASTERED_INTERVAL, STARTING_EASE, Date.parse(word.updated_at));
  if (!word.due_at) return { due_at: null, interval_days: 0, ease: STARTING_EASE, step: 0 };
  const interval_days = word.interval_days ?? 0;
  const steps = stepsOf(interval_days);
  const step = word.step === null || word.step === undefined
    ? null
    : Math.min(Math.max(0, word.step), steps.length - 1);
  return { due_at: word.due_at, interval_days, ease: word.ease ?? STARTING_EASE, step };
}

/** The schedule after an answer. `chance`, from 0 to 1, varies the long intervals a little. */
export function answer(word: WordItem, remembered: boolean, time: number, chance: number): Schedule {
  const { due_at, interval_days, ease, step } = scheduleOf(word);

  if (step !== null) {
    const next = remembered ? step + 1 : 0;
    if (next >= stepsOf(interval_days).length) return inDays(FIRST_INTERVAL, ease, time);
    return inMinutes(next, interval_days, ease, time);
  }
  if (!remembered) {
    const lower = Math.round((ease - EASE_LOSS) * 100) / 100;
    return inMinutes(0, FIRST_INTERVAL, Math.max(lower, LOWEST_EASE), time);
  }
  const daysLate = Math.max(0, dayOf(time) - dayOf(Date.parse(due_at!)));
  const hard = vary(interval_days * HARD_FACTOR, interval_days + 1, chance);
  return inDays(vary((interval_days + daysLate / 2) * ease, hard + 1, chance), ease, time);
}

/** Anki's "fuzz". Without it, words learned on the same day would always come back on the same day. */
function vary(days: number, shortest: number, chance: number): number {
  const limit = (n: number) => Math.min(Math.max(n, shortest), LONGEST_INTERVAL);
  const middle = limit(days);
  const daysBetween = (from: number, to: number) => Math.max(0, Math.min(middle, to) - from);
  const margin = middle < 2.5
    ? 0
    : 1 + 0.15 * daysBetween(2.5, 7) + 0.1 * daysBetween(7, 20) + 0.05 * daysBetween(20, Infinity);

  const first = limit(Math.round(middle - margin));
  let last = limit(Math.round(middle + margin));
  if (last === first && first > 2) last = limit(first + 1);
  return first + Math.floor(chance * (last - first + 1));
}

/** The words to answer today. The short steps never hold a word back: when nothing else is left, it comes a few minutes early. */
export const wordsForToday = (words: WordItem[], time: number): WordItem[] =>
  words.filter(word => {
    const { due_at, step } = scheduleOf(word);
    return step !== null || Date.parse(due_at!) <= time;
  });

/**
 * The next word to answer: first those whose short wait is over, then reviews (the most delayed day first, in any order)
 * mixed with new words (in the order they were added), then those still in a short wait.
 * The word that was just answered only comes back at once when it is the only one.
 */
export function pickWord(words: WordItem[], time: number, justAnswered?: string, random = Math.random): WordItem | undefined {
  const today = wordsForToday(words, time);
  const cards = today.filter(w => today.length === 1 || w.id !== justAnswered).map(word => ({ word, ...scheduleOf(word) }));
  const due = (card: { due_at: string | null }) => Date.parse(card.due_at!);

  const waiting = cards.filter(c => c.step !== null && c.due_at !== null).sort((a, b) => due(a) - due(b));
  if (waiting.length > 0 && due(waiting[0]) <= time) return waiting[0].word;

  const added = cards.filter(c => c.due_at === null).sort((a, b) => Date.parse(a.word.created_at) - Date.parse(b.word.created_at));
  const reviews = cards.filter(c => c.step === null).sort((a, b) => due(a) - due(b));
  if (random() * (added.length + reviews.length) < added.length) return added[0].word;

  const sameDay = reviews.filter(c => dayOf(due(c)) === dayOf(due(reviews[0])));
  return (sameDay[Math.floor(random() * sameDay.length)] ?? waiting[0])?.word;
}

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

function inWords(days: number): string {
  const oneDecimal = (n: number) => Math.round(n * 10) / 10;
  if (days < 365 / 12) return count(days, 'day');
  if (days < 365) return count(oneDecimal((days / 365) * 12), 'month');
  return count(oneDecimal(days / 365), 'year');
}

/** The wait that an answer gives: "10 min", "3 days". */
export const waitOf = ({ interval_days, step }: Schedule): string =>
  step === null ? inWords(interval_days) : `${stepsOf(interval_days)[step]} min`;

/** When a word comes back, seen from today: "new", "today", "tomorrow", "in 3 days". */
export function whenOf(word: WordItem, time: number): string {
  const { due_at } = scheduleOf(word);
  if (due_at === null) return 'new';
  const days = dayOf(Date.parse(due_at)) - dayOf(time);
  if (days < 1) return 'today';
  return days === 1 ? 'tomorrow' : `in ${inWords(days)}`;
}

/** When the first of these words comes back. */
export function nextReview(words: WordItem[], time: number): string | null {
  const due = (word: WordItem) => Date.parse(scheduleOf(word).due_at ?? word.created_at);
  const [first] = [...words].sort((a, b) => due(a) - due(b));
  return first ? whenOf(first, time) : null;
}
