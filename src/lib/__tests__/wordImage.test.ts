import { describe, expect, it, vi } from 'vitest';
import { extractMeaningCandidates, fetchWordImage } from '../wordImage';

describe('extractMeaningCandidates', () => {
  it('pulls short terms from comma-separated meanings and skips long explanations', () => {
    expect(extractMeaningCandidates('panela, frigideira')).toEqual(['panela', 'frigideira']);
    expect(extractMeaningCandidates('comprimido (de remédio)')).toEqual(['comprimido']);
    expect(extractMeaningCandidates('a very long sentence explaining the word in detail')).toEqual([]);
  });
});

describe('fetchWordImage', () => {
  it('uses the Portuguese meaning first so ambiguous English words like "pan" get the right photo', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: {
          pages: {
            1: {
              index: 1,
              title: 'Panela',
              description: 'utensílio de cozinha',
              thumbnail: { source: 'https://upload.wikimedia.org/panela.jpg' },
            },
          },
        },
      }),
    });

    const url = await fetchWordImage('pan', 'panela, frigideira', fetcher as unknown as typeof fetch);
    expect(url).toBe('https://upload.wikimedia.org/panela.jpg');
    expect(String(fetcher.mock.calls[0][0])).toContain('pt.wikipedia.org');
  });

  it('ignores disambiguation pages, SVGs, and unrelated album/movie articles', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: {
          pages: {
            1: {
              index: 1,
              title: 'Thrive',
              description: '2014 studio album by Casting Crowns',
              thumbnail: { source: 'https://upload.wikimedia.org/album.jpg' },
            },
            2: {
              index: 2,
              title: 'Thrive',
              pageprops: { disambiguation: '' },
              thumbnail: { source: 'https://upload.wikimedia.org/icon.svg' },
            },
          },
        },
      }),
    });

    const url = await fetchWordImage('thrive', null, fetcher as unknown as typeof fetch);
    expect(url).toBeNull();
  });

  it('falls back to English Wikipedia when there is no Portuguese meaning', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: {
          pages: {
            1: {
              index: 1,
              title: 'Frying pan',
              description: 'Flat-bottomed pan used for frying',
              thumbnail: { source: 'https://upload.wikimedia.org/frying-pan.jpg' },
            },
          },
        },
      }),
    });

    const url = await fetchWordImage('frying pan', null, fetcher as unknown as typeof fetch);
    expect(url).toBe('https://upload.wikimedia.org/frying-pan.jpg');
    expect(String(fetcher.mock.calls[0][0])).toContain('en.wikipedia.org');
  });

  it('returns null silently on network failure', async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await fetchWordImage('pan', 'panela', fetcher as unknown as typeof fetch)).toBeNull();
  });
});
