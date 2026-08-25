-- Create table for words
create table if not exists public.words (
  id uuid primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  word text not null,
  notes text,
  status text not null check (status in ('active', 'mastered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_deleted boolean not null default false
);

-- Enable RLS
alter table public.words enable row level security;

-- Policies
create policy "Users can read their own words" on public.words
  for select using (auth.uid() = user_id);

create policy "Users can insert their own words" on public.words
  for insert with check (auth.uid() = user_id);

create policy "Users can update their own words" on public.words
  for update using (auth.uid() = user_id);

create policy "Users can delete their own words" on public.words
  for delete using (auth.uid() = user_id);

-- Index for sync queries
create index if not exists idx_words_user_updated on public.words(user_id, updated_at);
