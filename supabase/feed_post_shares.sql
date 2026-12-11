-- Feed share + save counts (owner 2026-12-11): the feed card and post screen show ♡ · 💬 · 공유 N · 저장 N.
--   * community_post_shares: one row per member per post the first time they open the share sheet for it (taps
--     after that don't add up, so one person can't pump the number). Written by misaeng-web
--     (POST /api/community/{id}/share) with the service role key only.
--   * saves are already in public.post_saves (supabase/post_saves.sql, kind 'community').
--   * feed_post_counts(ids) returns both counts for many posts in one call (feed list pages).
-- Until this runs, the feed shows no share / save numbers and sharing still works.
-- Needs supabase/post_saves.sql first. Run in the Supabase SQL Editor (staging first, then production). Safe to re-run.

create table if not exists public.community_post_shares (
  post_id text not null,
  user_id text not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.community_post_shares enable row level security;
-- No policies: anon/authenticated cannot read or write. Only the service role (server) can.
revoke all on public.community_post_shares from anon, authenticated;
grant select, insert, delete on public.community_post_shares to service_role;

-- post_saves already has post_saves_target_idx (kind, target_id) for the save counts.

create or replace function public.feed_post_counts(p_ids text[])
returns table (post_id text, saves bigint, shares bigint)
language sql
stable
set search_path = public
as $$
  select i.id,
         (select count(*) from public.post_saves s where s.kind = 'community' and s.target_id = i.id),
         (select count(*) from public.community_post_shares f where f.post_id = i.id)
  from (select distinct unnest(p_ids) as id) i
$$;

revoke all on function public.feed_post_counts(text[]) from public, anon, authenticated;
grant execute on function public.feed_post_counts(text[]) to service_role;
