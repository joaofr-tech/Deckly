// Free, keyless reference photo lookup via Wikipedia (PT meaning first to disambiguate, then EN word).
// Filters out disambiguation pages, SVG icons, and unrelated media/place articles (albums, films, cities).

interface WikiPage {
  title?: string;
  index?: number;
  description?: string;
  pageprops?: { disambiguation?: string };
  thumbnail?: { source?: string; width?: number; height?: number };
}

interface WikiResponse {
  query?: { pages?: Record<string, WikiPage> };
}

const UNRELATED_DESCRIPTION =
  /\b(disambiguation|desambiguação|album|álbum|song|canção|single|film|movie|filme|television|tv series|série|band|banda|singer|cantor|actor|atriz|municipality|município|city|cidade|village|town|commune|county|district|surname|sobrenome|given name|prenome|video game|jogo eletrônico|novel|romance|magazine|revista)\b/i;

const normalize = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^(a|an|the|to|o|a|os|as|um|uma)\s+/i, '');

/** Extracts up to two short candidate terms from a user's meaning string (e.g. "panela, frigideira" -> ["panela", "frigideira"]). */
export function extractMeaningCandidates(notes: string | null | undefined): string[] {
  if (!notes) return [];
  const raw = notes
    .replace(/\([^)]*\)/g, ' ')
    .replace(/["'“”‘’]/g, ' ')
    .split(/[,;/\n]|(?:\s+ou\s+)|(?:\s+or\s+)/i)
    .map(part => part.trim())
    .filter(Boolean);

  const candidates: string[] = [];
  for (const part of raw) {
    const words = part.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 3 && part.length <= 32) {
      candidates.push(part);
    }
    if (candidates.length >= 2) break;
  }
  return candidates;
}

function isGoodMatch(term: string, page: WikiPage): boolean {
  if (!page.title || !page.thumbnail?.source) return false;
  if (page.pageprops?.disambiguation !== undefined) return false;
  if (/\.svg(?:\?|$)/i.test(page.thumbnail.source)) return false;
  if (page.description && UNRELATED_DESCRIPTION.test(page.description)) return false;

  const target = normalize(term);
  const title = normalize(page.title.replace(/\s*\([^)]*\)\s*$/, ''));
  if (!target || !title) return false;

  return (
    title === target ||
    title === `${target}s` ||
    `${title}s` === target ||
    title === `${target}es` ||
    `${title}es` === target
  );
}

async function queryWikipedia(
  lang: 'pt' | 'en',
  term: string,
  fetcher: typeof fetch
): Promise<string | null> {
  const clean = term.trim();
  if (!clean) return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 6000) : null;
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&origin=*&format=json` +
    `&generator=search&gsrsearch=${encodeURIComponent(clean)}&gsrlimit=4` +
    `&prop=pageimages|pageprops|description&piprop=thumbnail&pithumbsize=320`;

  try {
    const response = await fetcher(url, { signal: controller?.signal });
    if (!response.ok) return null;
    const data = (await response.json()) as WikiResponse;
    const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
    const match = pages.find(page => isGoodMatch(clean, page));
    return match?.thumbnail?.source ?? null;
  } catch {
    return null;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

/**
 * Fetches a free Wikipedia thumbnail for a flashcard.
 * Checks short Portuguese meaning terms first (so "pan" + "panela" finds a cooking pan, not the Greek god),
 * then falls back to the English word itself. Never throws.
 */
export async function fetchWordImage(
  word: string,
  notes?: string | null,
  fetcher: typeof fetch = fetch
): Promise<string | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  for (const term of extractMeaningCandidates(notes)) {
    const found = await queryWikipedia('pt', term, fetcher);
    if (found) return found;
  }

  const cleanWord = word.trim();
  if (cleanWord && cleanWord.split(/\s+/).length <= 3) {
    return queryWikipedia('en', cleanWord, fetcher);
  }

  return null;
}

const lookedUpImageIds = new Set<string>();

export function resetWordImageCache() {
  lookedUpImageIds.clear();
}

export function markWordImageLookedUp(wordId: string) {
  lookedUpImageIds.add(wordId);
}

export function wasWordImageLookedUp(wordId: string) {
  return lookedUpImageIds.has(wordId);
}
