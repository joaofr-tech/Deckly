import { describe, expect, it, vi } from 'vitest';
import { fetchPronunciation, ipaToPortuguese, speakWord } from '../pronunciation';

describe('ipaToPortuguese', () => {
  it('converts common English IPA strings into readable Brazilian Portuguese guides', () => {
    expect(ipaToPortuguese('/pɪl/')).toBe('píu');
    expect(ipaToPortuguese('/θraɪv/')).toBe('thráiv');
    expect(ipaToPortuguese('/ˈkændɪd/')).toBe('kéndid');
    expect(ipaToPortuguese('/ˈwɔːtər/')).toBe('uóter');
    expect(ipaToPortuguese('/ðoʊ/')).toBe('dôu');
    expect(ipaToPortuguese('/haʊs/')).toBe('ráus');
    expect(ipaToPortuguese('/ˈsoʊfə/')).toBe('sôufa');
  });

  it('returns null for empty or invalid input', () => {
    expect(ipaToPortuguese(null)).toBeNull();
    expect(ipaToPortuguese('')).toBeNull();
    expect(ipaToPortuguese('   ')).toBeNull();
  });
});

describe('fetchPronunciation', () => {
  it('prefers US audio and its matching IPA from the dictionary response', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          word: 'pill',
          phonetic: '/pɪl/',
          phonetics: [
            { text: '/pɪl/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/pill-uk.mp3' },
            { text: '/pɪl/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/pill-us.mp3' },
          ],
        },
      ],
    });

    const result = await fetchPronunciation('pill', fetcher as unknown as typeof fetch);
    expect(result).toEqual({
      phonetic: '/pɪl/',
      audioUrl: 'https://api.dictionaryapi.dev/media/pronunciations/en/pill-us.mp3',
    });
  });

  it('skips network calls for multi-word phrases and returns nulls gracefully', async () => {
    const fetcher = vi.fn();
    expect(await fetchPronunciation('to figure out', fetcher as unknown as typeof fetch)).toEqual({
      phonetic: null,
      audioUrl: null,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('returns nulls without throwing when the dictionary returns 404 or fails', async () => {
    const notFound = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    expect(await fetchPronunciation('notarealword', notFound as unknown as typeof fetch)).toEqual({
      phonetic: null,
      audioUrl: null,
    });

    const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await fetchPronunciation('pill', offline as unknown as typeof fetch)).toEqual({
      phonetic: null,
      audioUrl: null,
    });
  });
});

describe('speakWord', () => {
  it('falls back to speechSynthesis when there is no dictionary audio URL', async () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    class FakeUtterance {
      lang = '';
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel,
        getVoices: () => [{ lang: 'en-US', name: 'English' }],
        speak: (u: FakeUtterance) => {
          speak(u);
          u.onend?.();
        },
      },
    });

    await speakWord('to figure out', null);
    expect(cancel).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0][0].text).toBe('to figure out');
    expect(speak.mock.calls[0][0].lang).toBe('en-US');

    vi.unstubAllGlobals();
  });
});
