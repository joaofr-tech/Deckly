import { wordsRepo } from '../db/wordsRepository';
import {
  fetchPronunciation,
  markPronunciationLookedUp,
  wasPronunciationLookedUp,
} from '../lib/pronunciation';
import { syncEngine } from './syncEngine';

/**
 * Looks up IPA and dictionary audio in the background and saves them onto the word.
 * Safe to call repeatedly: each wordId is only fetched once per session unless `force` is true.
 */
export async function enrichWordPronunciation(
  userId: string,
  wordId: string,
  wordText: string,
  force = false
): Promise<void> {
  if (!force && wasPronunciationLookedUp(wordId)) return;
  markPronunciationLookedUp(wordId);

  const { phonetic, audioUrl } = await fetchPronunciation(wordText);
  if (!phonetic && !audioUrl) return;

  const saved = await wordsRepo.savePronunciation(wordId, wordText, phonetic, audioUrl);
  if (saved) syncEngine.triggerDebouncedSync(userId);
}
