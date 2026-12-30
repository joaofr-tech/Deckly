-- Automatic reference photo for the back of a flashcard (src/lib/wordImage.ts).
-- null: not looked up yet or no suitable photo found. Empty string '': user hid the photo manually.

alter table public.deckly_words
  add column if not exists image_url text;
