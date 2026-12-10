-- Feed polls (owner 2026-12-10): votes on a 질문·자유 feed post's poll.
-- The poll itself (options, single / multiple choice, end time) lives on the post JSON in Storage
-- (`community/{id}.json` → `poll`); only the votes are here, so concurrent votes never overwrite each other.
-- Written by misaeng-web (POST / DELETE /api/community/{id}/poll/vote) with the service role key only.
-- Who voted for what is never exposed: the API only returns counts and the viewer's own choices.
-- Until this runs, polls show with 0 votes and voting answers 503.
-- Run in the Supabase SQL Editor (staging first, then production). Safe to re-run.

create table if not exists public.community_poll_votes (
  post_id text not null,
  option_id text not null,
  user_id text not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, option_id)
);
create index if not exists community_poll_votes_post_idx on public.community_poll_votes (post_id);

alter table public.community_poll_votes enable row level security;
-- No policies: anon/authenticated cannot read or write. Only the service role (server) can.
revoke all on public.community_poll_votes from anon, authenticated;
grant select, insert, update, delete on public.community_poll_votes to service_role;

-- Replace a member's choice on one poll in one transaction (vote / change vote). An empty array retracts it.
-- The advisory lock serializes two quick taps of the same member, so a multiple-choice poll never ends up
-- with the union of two submissions.
create or replace function public.community_poll_vote(p_post_id text, p_user_id text, p_option_ids text[])
returns void
language plpgsql
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('community_poll:' || p_post_id || ':' || p_user_id));
  delete from public.community_poll_votes where post_id = p_post_id and user_id = p_user_id;
  if p_option_ids is not null and array_length(p_option_ids, 1) > 0 then
    insert into public.community_poll_votes (post_id, option_id, user_id)
    select p_post_id, o, p_user_id from (select distinct unnest(p_option_ids) as o) s
    on conflict do nothing;
  end if;
end;
$$;

-- Counts for a page of posts: one row per (post, option) with votes, the post's distinct voters and whether the
-- viewer (p_user_id, may be null) picked that option.
create or replace function public.community_poll_tally(p_post_ids text[], p_user_id text default null)
returns table (post_id text, option_id text, votes integer, voters integer, mine boolean)
language sql
stable
set search_path = public
as $$
  with v as (
    select * from public.community_poll_votes where community_poll_votes.post_id = any(p_post_ids)
  ),
  per_post as (
    select v.post_id, count(distinct v.user_id)::integer as n from v group by v.post_id
  )
  select v.post_id, v.option_id, count(*)::integer, max(per_post.n), coalesce(bool_or(v.user_id = p_user_id), false)
  from v join per_post on per_post.post_id = v.post_id
  group by v.post_id, v.option_id
$$;

revoke all on function public.community_poll_vote(text, text, text[]) from public, anon, authenticated;
revoke all on function public.community_poll_tally(text[], text) from public, anon, authenticated;
grant execute on function public.community_poll_vote(text, text, text[]) to service_role;
grant execute on function public.community_poll_tally(text[], text) to service_role;

notify pgrst, 'reload schema';
