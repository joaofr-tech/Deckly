-- Pronunciation (IPA) and dictionary audio link for each word (src/lib/pronunciation.ts).
-- Optional: phrases, offline words, and older versions of the app leave them empty and keep working.

alter table public.deckly_words
  add column if not exists phonetic text,
  add column if not exists audio_url text;
