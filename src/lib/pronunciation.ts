// Automatic English pronunciation lookup (Free Dictionary API), IPA -> Brazilian Portuguese guide,
// and audio playback with built-in browser speech synthesis as an offline/phrase fallback.

export interface PronunciationData {
  phonetic: string | null;
  audioUrl: string | null;
}

interface DictionaryPhonetic {
  text?: string;
  audio?: string;
}

interface DictionaryEntry {
  phonetic?: string;
  phonetics?: DictionaryPhonetic[];
}

const SINGLE_WORD = /^[a-zA-Z]+(?:['’-][a-zA-Z]+)*$/;
const DICTIONARY_API = 'https://api.dictionaryapi.dev/api/v2/entries/en/';

function normalizeIpa(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if ((trimmed.startsWith('/') && trimmed.endsWith('/')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    return trimmed;
  }
  return `/${trimmed.replace(/^\/+|\/+$/g, '')}/`;
}

function normalizeAudio(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return null;
}

const isUsAudio = (url: string) => /-us\.mp3(?:$|\?)|\/us\//i.test(url);

/** Fetches IPA and dictionary audio for a single English word. Never throws. */
export async function fetchPronunciation(
  word: string,
  fetcher: typeof fetch = fetch
): Promise<PronunciationData> {
  const clean = word.trim();
  if (!clean || !SINGLE_WORD.test(clean)) return { phonetic: null, audioUrl: null };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { phonetic: null, audioUrl: null };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 6000) : null;

  try {
    const response = await fetcher(`${DICTIONARY_API}${encodeURIComponent(clean.toLowerCase())}`, {
      signal: controller?.signal,
    });
    if (!response.ok) return { phonetic: null, audioUrl: null };
    const entries = (await response.json()) as DictionaryEntry[];
    if (!Array.isArray(entries) || entries.length === 0) return { phonetic: null, audioUrl: null };

    const items: { text: string | null; audio: string | null }[] = [];
    for (const entry of entries) {
      if (Array.isArray(entry.phonetics)) {
        for (const p of entry.phonetics) {
          items.push({ text: normalizeIpa(p.text), audio: normalizeAudio(p.audio) });
        }
      }
      if (entry.phonetic) {
        items.push({ text: normalizeIpa(entry.phonetic), audio: null });
      }
    }

    const usWithBoth = items.find(i => i.audio && isUsAudio(i.audio) && i.text);
    const usAudio = items.find(i => i.audio && isUsAudio(i.audio));
    const anyAudio = items.find(i => i.audio);
    const bestAudio = usWithBoth ?? usAudio ?? anyAudio;

    const phonetic = bestAudio?.text ?? items.find(i => i.text)?.text ?? null;
    const audioUrl = bestAudio?.audio ?? null;
    return { phonetic, audioUrl };
  } catch {
    return { phonetic: null, audioUrl: null };
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

const IPA_RULES: [string, string][] = [
  // Affricates & r-colored vowels first
  ['tʃ', 'tch'],
  ['dʒ', 'dj'],
  ['ɑːr', 'ár'],
  ['ɑr', 'ár'],
  ['ɔːr', 'ór'],
  ['ɔr', 'ór'],
  ['ɜːr', 'er'],
  ['ɜr', 'er'],
  ['ər', 'er'],
  ['ɪr', 'ír'],
  ['ir', 'ír'],
  // Diphthongs
  ['aɪ', 'ái'],
  ['aʊ', 'áu'],
  ['eɪ', 'êi'],
  ['oʊ', 'ôu'],
  ['əʊ', 'ôu'],
  ['ɔɪ', 'ói'],
  ['ɪə', 'ía'],
  ['iə', 'ía'],
  ['eə', 'éa'],
  ['ɛə', 'éa'],
  ['ʊə', 'úa'],
  // Long & single vowels
  ['iː', 'i'],
  ['uː', 'u'],
  ['ɑː', 'á'],
  ['ɔː', 'ó'],
  ['ɜː', 'er'],
  ['ɝ', 'er'],
  ['ɚ', 'er'],
  ['ɪ', 'i'],
  ['i', 'i'],
  ['ʊ', 'u'],
  ['u', 'u'],
  ['ɛ', 'é'],
  ['e', 'é'],
  ['æ', 'é'],
  ['ɑ', 'á'],
  ['ɒ', 'ó'],
  ['ɔ', 'ó'],
  ['ʌ', 'â'],
  ['ɜ', 'er'],
  // Consonants
  ['θ', 'th'],
  ['ð', 'd'],
  ['ʃ', 'ch'],
  ['ʒ', 'j'],
  ['ŋ', 'ng'],
  ['ɹ', 'r'],
  ['ɾ', 'r'],
  ['ɡ', 'g'],
  ['j', 'i'],
  ['w', 'u'],
  ['h', 'r'],
  ['k', 'k'],
  ['ː', ''],
];

const VOWELS = /[aeiouáéíóúâêô]/i;
const ACCENTED = /[áéíóúâêô]/i;

function addAcuteToFirstVowel(syllable: string): string {
  if (ACCENTED.test(syllable)) return syllable;
  return syllable.replace(/[aeiou]/, ch => ({ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' }[ch] ?? ch));
}

function convertChunk(chunk: string, stressed: boolean): string {
  let out = '';
  let i = 0;
  while (i < chunk.length) {
    // Schwa: "a" at the end of a chunk ("sofa" -> "sôufa"), "e" before a consonant
    if (chunk[i] === 'ə') {
      const next = chunk[i + 1];
      if (next === 'r') {
        out += 'er';
        i += 2;
        continue;
      }
      if (next === 'ʊ') {
        out += 'ôu';
        i += 2;
        continue;
      }
      out += i === chunk.length - 1 ? 'a' : 'e';
      i += 1;
      continue;
    }

    let matched = false;
    for (const [pattern, replacement] of IPA_RULES) {
      if (chunk.startsWith(pattern, i)) {
        out += replacement;
        i += pattern.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      const ch = chunk[i];
      if (/[a-z]/.test(ch)) out += ch;
      i += 1;
    }
  }

  // Brazilian Portuguese dark-L vocalization at word/syllable end after a non-u vowel: "pill" (/pɪl/) -> "píu"
  out = out.replace(/([aeioáéíóâêô])l$/i, '$1u');
  if (stressed) out = addAcuteToFirstVowel(out);
  return out;
}

/** Converts an English IPA string (e.g. "/pɪl/") into an approximate Brazilian Portuguese reading ("píu"). */
export function ipaToPortuguese(ipa: string | null | undefined): string | null {
  if (!ipa) return null;
  const cleaned = ipa
    .trim()
    .replace(/^[/[\s]+|[/\]\s]+$/g, '')
    .replace(/[ˌ()]/g, '')
    .replace(/ː/g, 'ː');
  if (!cleaned) return null;

  // Split by spaces if multi-word IPA, otherwise handle primary stress mark ˈ
  const words = cleaned.split(/\s+/).filter(Boolean);
  const converted = words.map(token => {
    const hasStress = token.includes('ˈ');
    const parts = token.split('.').filter(Boolean);
    if (parts.length > 1) {
      return parts
        .map(part => convertChunk(part.replace(/ˈ/g, ''), part.includes('ˈ')))
        .join('');
    }
    if (hasStress) {
      const idx = token.indexOf('ˈ');
      const before = token.slice(0, idx);
      const after = token.slice(idx + 1);
      return convertChunk(before, false) + convertChunk(after, true);
    }
    // Single-syllable word without explicit stress mark: stress its vowel so "/pɪl/" -> "píu"
    const raw = convertChunk(token, false);
    return VOWELS.test(raw) ? addAcuteToFirstVowel(raw) : raw;
  });

  const result = converted.join(' ').trim();
  return result || null;
}

function speakWithSynthesis(word: string): Promise<void> {
  return new Promise(resolve => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const enVoice = voices.find(v => /^en[-_]US/i.test(v.lang)) ?? voices.find(v => /^en/i.test(v.lang));
      if (enVoice) utterance.voice = enVoice;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

let activeAudio: HTMLAudioElement | null = null;

/** Plays the dictionary audio if available and online, falling back to browser English speech synthesis. */
export async function speakWord(word: string, audioUrl?: string | null): Promise<void> {
  const clean = word.trim();
  if (!clean) return;

  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }

  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (audioUrl && online && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(audioUrl);
      activeAudio = audio;
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('Audio playback failed'));
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.catch(reject);
        }
      });
      if (activeAudio === audio) activeAudio = null;
      return;
    } catch {
      activeAudio = null;
    }
  }

  await speakWithSynthesis(clean);
}

/** Tracks which wordIds were already looked up in this session so misses are not retried in a loop. */
const lookedUpIds = new Set<string>();

export function resetPronunciationCache() {
  lookedUpIds.clear();
}

export function markPronunciationLookedUp(wordId: string) {
  lookedUpIds.add(wordId);
}

export function wasPronunciationLookedUp(wordId: string) {
  return lookedUpIds.has(wordId);
}
