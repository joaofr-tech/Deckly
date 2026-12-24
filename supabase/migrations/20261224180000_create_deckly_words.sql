-- The words of each account, with the rules that keep its devices equal.

create sequence public.deckly_words_server_seq;

create table public.deckly_words (
  id uuid not null, -- created on the device
  user_id uuid not null references auth.users (id) on delete cascade,
  word text not null,
  notes text,
  status text not null check (status in ('active', 'mastered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), -- when the word was changed on the device
  is_deleted boolean not null default false,
  server_seq bigint not null, -- order in which the changes arrived here
  primary key (user_id, id)
);

alter sequence public.deckly_words_server_seq owned by public.deckly_words.server_seq;

-- A device asks for "everything after change N".
create index deckly_words_user_seq on public.deckly_words (user_id, server_seq);

-- Each account reads and writes only its own words.
alter table public.deckly_words enable row level security;

revoke all on public.deckly_words from anon, authenticated;
revoke all on sequence public.deckly_words_server_seq from anon, authenticated;
grant select, insert, update on public.deckly_words to authenticated;
grant usage on sequence public.deckly_words_server_seq to authenticated;

create policy "Read own words" on public.deckly_words
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Add own words" on public.deckly_words
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Change own words" on public.deckly_words
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.deckly_words_on_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- One write at a time per account. Otherwise a device could read change 8 before change 7 exists, and never ask for 7.
  perform pg_advisory_xact_lock(hashtextextended('deckly_words ' || new.user_id, 0));

  -- The newest change wins. An older one that arrives late leaves the word as it is...
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    new := old;
  end if;

  -- ...but still gives it a new number, so that the late device downloads the version that won.
  new.server_seq := nextval('public.deckly_words_server_seq');
  return new;
end;
$$;

create trigger deckly_words_on_write
  before insert or update on public.deckly_words
  for each row execute function public.deckly_words_on_write();
