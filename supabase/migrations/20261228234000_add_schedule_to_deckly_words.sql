-- When each word comes back to be reviewed. The app decides it (src/lib/schedule.ts).
-- All empty: the word was never answered. A device with the previous version of the app does not know them and keeps working.

alter table public.deckly_words
  add column due_at timestamptz, -- when the word comes back
  add column interval_days integer, -- days between its last two reviews; 0 while it is being learned
  add column ease real, -- how much the interval grows when the word is remembered
  add column step smallint; -- which of the short waits it is in; empty after them
