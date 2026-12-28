create table if not exists public.word_review_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  word_key text not null,
  unit_id text not null,
  source text not null check (source in ('gept','ww2')),
  mode text not null,
  is_correct boolean not null,
  user_answer text,
  created_at timestamptz not null default now()
);
create index if not exists wre_user_word_time_idx on public.word_review_events (user_id, word_key, created_at desc);
create index if not exists wre_user_time_idx on public.word_review_events (user_id, created_at desc);
alter table public.word_review_events enable row level security;
create policy wre_select on public.word_review_events for select to authenticated using ((select auth.uid()) = user_id);
create policy wre_insert on public.word_review_events for insert to authenticated with check ((select auth.uid()) = user_id);
grant select, insert on public.word_review_events to authenticated;
