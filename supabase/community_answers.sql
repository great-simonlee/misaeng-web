-- Feed questions + 답변 채택 (owner 2026-12-10): one adopted answer per 질문 post on the 질문·자유 feed.
--
-- The question / adoption itself lives on the post JSON in Storage (`community/{id}.json` → isQuestion,
-- adoptedCommentId, adoptedAt), so a question shows 해결됨 even before this file runs. This table only records
-- every adoption and its point payout so the ERP can review it:
--   * the answerer earns earn.accepted_answer (20P), system-paid (nothing is taken from the asker; the asker earns
--     nothing for adopting), and only when every rule passes (community_answer_adopt below + checks misaeng-web
--     makes on the profiles before calling it);
--   * a payable adoption is 'pending' for rule.accepted_answer_pending_hours (72 h), then misaeng-web pays it into
--     point_ledger (idempotency key earn:accepted_answer:{id}) and marks it 'paid' — lazily when the answerer's points
--     are read, and from POST /api/internal/points/answer-adoptions (ERP / cron);
--   * undo (within 10 min), a deleted post or answer, a post/answer hidden by reports or the ERP, or a deleted /
--     suspended answerer before payout → 'cancelled';
--   * an adoption that breaks a rule is still shown as 채택 but recorded 'unpaid' with unpaid_reason;
--   * `flag` marks cases for a human look: linked accounts, the same pair ≥ 3 adoptions in 90 days, referral pairs.
-- Written by misaeng-web with the service role key only (RLS on, no policies).
--
-- HOW TO RUN: Supabase SQL Editor, staging (okmppnhiwzlnfarosvds) first, then production. Safe to re-run.
-- Needs supabase/points.sql (point_rules) to have run first. Optional tables it looks at when present:
-- analytics_events / analytics_identities (supabase/analytics.sql), auth_accounts / legacy_users (misaeng_auth.sql),
-- push_devices (push.sql).

create table if not exists public.community_answer_adoptions (
  id uuid primary key default gen_random_uuid(),
  post_id text not null,
  comment_id text not null,
  asker_id text not null,
  answerer_id text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'unpaid')),
  -- why no points were paid (status unpaid): points_disabled | answerer_unavailable | not_verified | linked |
  -- account_too_new | pair_recent | daily_cap
  unpaid_reason text,
  -- why a pending/unpaid adoption ended (status cancelled): undone | post_deleted | comment_deleted | post_hidden |
  -- comment_hidden | adoption_changed | answerer_unavailable
  cancel_reason text,
  points integer not null default 0,          -- what the adoption pays (0 = nothing)
  -- comma-separated review marks: linked:<what>,pair_repeat,referral
  flag text,
  space text,                                  -- community space of the post (ko / vi / ja)
  created_at timestamptz not null default now(),
  settles_at timestamptz not null,
  resolved_at timestamptz,                     -- paid / cancelled time
  ledger_id uuid,                              -- point_ledger row of the payout
  reviewed_by text,                            -- ERP admin who looked at a flagged row
  reviewed_at timestamptz,
  review_note text
);

-- one live adoption per question (a cancelled one can be followed by a new one)
create unique index if not exists community_answer_adoptions_live_post_idx
  on public.community_answer_adoptions (post_id) where status in ('pending', 'paid', 'unpaid');
create index if not exists community_answer_adoptions_pair_idx
  on public.community_answer_adoptions (asker_id, answerer_id, created_at desc);
create index if not exists community_answer_adoptions_answerer_idx
  on public.community_answer_adoptions (answerer_id, created_at desc);
create index if not exists community_answer_adoptions_due_idx
  on public.community_answer_adoptions (settles_at) where status = 'pending';
create index if not exists community_answer_adoptions_flag_idx
  on public.community_answer_adoptions (created_at desc) where flag is not null;

alter table public.community_answer_adoptions enable row level security;
revoke all on public.community_answer_adoptions from anon, authenticated;
grant select, insert, update, delete on public.community_answer_adoptions to service_role;

-- MARK: rules (editable in ERP → Misaeng → Points → Rules). The feature row existed (5P, off) since points.sql.

insert into public.point_rules (key, value, enabled, description) values
  ('earn.accepted_answer', 20, true, 'Feed question: the answerer whose comment the asker adopted. System-paid after rule.accepted_answer_pending_hours, only when every anti-abuse rule passes')
on conflict (key) do update
  set value = 20, enabled = true, description = excluded.description, updated_at = now();

insert into public.point_rules (key, value, enabled, description) values
  ('cap.accepted_answer_daily', 60, true, 'Max adopted-answer points one answerer can get per New York day (pending + paid)'),
  ('rule.accepted_answer_min_account_days', 7, true, 'Answerer account age (days) needed for adopted-answer points'),
  ('rule.accepted_answer_pair_days', 30, true, 'Days before the same asker → answerer pair can pay again'),
  ('rule.accepted_answer_pending_hours', 72, true, 'Hours an adopted-answer reward stays pending before it is paid')
on conflict (key) do nothing;

insert into public.point_rules_history (target, key, before, after, changed_by, note)
select 'rule', key, null, jsonb_build_object('value', value, 'enabled', enabled), 'community_answers.sql', 'Feed questions + answer adoption'
from public.point_rules
where key in ('earn.accepted_answer', 'cap.accepted_answer_daily', 'rule.accepted_answer_min_account_days',
              'rule.accepted_answer_pair_days', 'rule.accepted_answer_pending_hours')
  and not exists (
    select 1 from public.point_rules_history h
    where h.key = point_rules.key and h.changed_by = 'community_answers.sql'
  );

-- MARK: account age — earliest sign of the account. Ellieo-era members (legacy_users) count as old.
-- null = nothing known (treated as too new). security definer: reads auth.users.

create or replace function public.community_account_created_at(p_uid text)
returns timestamptz
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_at timestamptz;
  v_candidate timestamptz;
begin
  begin
    if exists (select 1 from public.legacy_users where uid = p_uid) then
      return '-infinity'::timestamptz;
    end if;
  exception when undefined_table then null;
  end;
  begin
    select least(min(u.created_at), min(a.created_at)) into v_candidate
      from public.auth_accounts a left join auth.users u on u.id = a.auth_user_id
      where a.uid = p_uid;
    v_at := v_candidate;
  exception when undefined_table or insufficient_privilege then null;
  end;
  begin
    select min(ts) into v_candidate from public.analytics_events where user_id = p_uid;
    if v_candidate is not null and (v_at is null or v_candidate < v_at) then v_at := v_candidate; end if;
  exception when undefined_table then null;
  end;
  return v_at;
end;
$$;

-- MARK: device links — an app install / browser (analytics anonymous_id) used by both accounts, or one push token
-- registered to both. push_devices keys rows by token, so a token that moved from one account to the other only shows
-- up through analytics; anonymous ids come from the last 180 days of events plus analytics_identities.

create or replace function public.community_accounts_device_linked(p_a text, p_b text)
returns text[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_out text[] := '{}';
begin
  if p_a is null or p_b is null or p_a = p_b then return v_out; end if;
  begin
    if exists (
      with a as (
        select anonymous_id from public.analytics_events where user_id = p_a and ts > now() - interval '180 days'
        union select anonymous_id from public.analytics_identities where user_id = p_a
      ),
      b as (
        select anonymous_id from public.analytics_events where user_id = p_b and ts > now() - interval '180 days'
        union select anonymous_id from public.analytics_identities where user_id = p_b
      )
      select 1 from a join b using (anonymous_id)
    ) then
      v_out := v_out || 'device';
    end if;
  exception when undefined_table then null;
  end;
  begin
    if exists (
      select 1 from public.push_devices x join public.push_devices y on x.token = y.token
      where x.user_id = p_a and y.user_id = p_b
    ) then
      v_out := v_out || 'push_token';
    end if;
  exception when undefined_table then null;
  end;
  return v_out;
end;
$$;

-- MARK: adopt — records one adoption and decides whether it pays.
-- misaeng-web passes what it checked on the profiles (Storage JSON): p_precheck_reason (points_disabled /
-- answerer_unavailable / not_verified), p_linked (shared phone, email, Instagram, parent link) and p_flags (referral).
-- Returns { ok, id, status, unpaid_reason, points, settles_at, flag } or { ok:false, error:'already_adopted' }.

create or replace function public.community_answer_adopt(
  p_post_id text,
  p_comment_id text,
  p_asker_id text,
  p_answerer_id text,
  p_points integer,
  p_daily_cap integer default 60,
  p_min_account_days integer default 7,
  p_pair_days integer default 30,
  p_pending_hours integer default 72,
  p_precheck_reason text default null,
  p_linked text[] default '{}',
  p_flags text[] default '{}',
  p_space text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.community_answer_adoptions%rowtype;
  v_linked text[] := coalesce(p_linked, '{}');
  v_flags text[] := coalesce(p_flags, '{}');
  v_reason text := nullif(p_precheck_reason, '');
  v_created timestamptz;
  v_day_start timestamptz;
  v_today integer;
  v_pair90 integer;
  v_status text;
  v_row public.community_answer_adoptions%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext('community_answer:' || p_post_id));
  perform pg_advisory_xact_lock(hashtext('community_answerer:' || p_answerer_id));

  select * into v_existing from public.community_answer_adoptions
    where post_id = p_post_id and status in ('pending', 'paid', 'unpaid') limit 1;
  if found then
    if v_existing.comment_id = p_comment_id then
      return jsonb_build_object('ok', true, 'duplicate', true, 'id', v_existing.id, 'status', v_existing.status,
        'unpaid_reason', v_existing.unpaid_reason, 'points', v_existing.points, 'settles_at', v_existing.settles_at,
        'flag', v_existing.flag);
    end if;
    return jsonb_build_object('ok', false, 'error', 'already_adopted');
  end if;

  v_linked := v_linked || public.community_accounts_device_linked(p_asker_id, p_answerer_id);

  if v_reason is null and coalesce(p_points, 0) <= 0 then v_reason := 'points_disabled'; end if;
  if v_reason is null and array_length(v_linked, 1) > 0 then v_reason := 'linked'; end if;
  if v_reason is null then
    v_created := public.community_account_created_at(p_answerer_id);
    if v_created is null or v_created > now() - make_interval(days => greatest(coalesce(p_min_account_days, 7), 0)) then
      v_reason := 'account_too_new';
    end if;
  end if;
  if v_reason is null and exists (
    select 1 from public.community_answer_adoptions
    where asker_id = p_asker_id and answerer_id = p_answerer_id and status in ('pending', 'paid')
      and created_at > now() - make_interval(days => greatest(coalesce(p_pair_days, 30), 0))
  ) then
    v_reason := 'pair_recent';
  end if;
  if v_reason is null then
    v_day_start := (date_trunc('day', now() at time zone 'America/New_York')) at time zone 'America/New_York';
    select coalesce(sum(points), 0)::integer into v_today from public.community_answer_adoptions
      where answerer_id = p_answerer_id and status in ('pending', 'paid') and created_at >= v_day_start;
    if p_daily_cap is not null and v_today + p_points > p_daily_cap then v_reason := 'daily_cap'; end if;
  end if;

  -- review marks
  select count(*)::integer + 1 into v_pair90 from public.community_answer_adoptions
    where asker_id = p_asker_id and answerer_id = p_answerer_id and created_at > now() - interval '90 days';
  if v_pair90 >= 3 then v_flags := v_flags || 'pair_repeat'; end if;
  if array_length(v_linked, 1) > 0 then
    v_flags := array['linked:' || array_to_string(array(select distinct unnest(v_linked) order by 1), '+')] || v_flags;
  end if;

  v_status := case when v_reason is null then 'pending' else 'unpaid' end;
  insert into public.community_answer_adoptions
    (post_id, comment_id, asker_id, answerer_id, status, unpaid_reason, points, flag, space, settles_at, resolved_at)
  values
    (p_post_id, p_comment_id, p_asker_id, p_answerer_id, v_status, v_reason,
     case when v_status = 'pending' then p_points else 0 end,
     nullif(array_to_string(array(select distinct unnest(v_flags)), ','), ''),
     p_space,
     now() + make_interval(hours => greatest(coalesce(p_pending_hours, 72), 0)),
     case when v_status = 'unpaid' then now() else null end)
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status, 'unpaid_reason', v_row.unpaid_reason,
    'points', v_row.points, 'settles_at', v_row.settles_at, 'flag', v_row.flag);
end;
$$;

-- MARK: cancel — undo, deleted post / answer, hidden content. Only pending / unpaid rows (a paid row stays paid).
-- p_comment_id null = every live adoption of the post. Returns the number of rows cancelled.

create or replace function public.community_answer_cancel(p_post_id text, p_reason text, p_comment_id text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtext('community_answer:' || p_post_id));
  update public.community_answer_adoptions
    set status = 'cancelled', cancel_reason = p_reason, resolved_at = now()
    where post_id = p_post_id and status in ('pending', 'unpaid')
      and (p_comment_id is null or comment_id = p_comment_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- MARK: settle bookkeeping — misaeng-web pays into point_ledger first (idempotent key), then marks the row.

create or replace function public.community_answer_mark(p_id uuid, p_status text, p_reason text default null, p_ledger_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if p_status not in ('paid', 'cancelled') then return false; end if;
  update public.community_answer_adoptions
    set status = p_status,
        cancel_reason = case when p_status = 'cancelled' then p_reason else cancel_reason end,
        ledger_id = coalesce(p_ledger_id, ledger_id),
        resolved_at = now()
    where id = p_id and status = 'pending';
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.community_account_created_at(text) from public, anon, authenticated;
revoke all on function public.community_accounts_device_linked(text, text) from public, anon, authenticated;
revoke all on function public.community_answer_adopt(text, text, text, text, integer, integer, integer, integer, integer, text, text[], text[], text) from public, anon, authenticated;
revoke all on function public.community_answer_cancel(text, text, text) from public, anon, authenticated;
revoke all on function public.community_answer_mark(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.community_account_created_at(text) to service_role;
grant execute on function public.community_accounts_device_linked(text, text) to service_role;
grant execute on function public.community_answer_adopt(text, text, text, text, integer, integer, integer, integer, integer, text, text[], text[], text) to service_role;
grant execute on function public.community_answer_cancel(text, text, text) to service_role;
grant execute on function public.community_answer_mark(uuid, text, text, uuid) to service_role;

-- MARK: optional hourly settle (NOT scheduled by this file — no new cron unless the team wants it).
-- Rewards are also settled lazily whenever the answerer's points / app home are read. To settle on time for people
-- who don't open the app, schedule it like verification.sql's 'verification-cleanup-hourly':
--   select cron.schedule('answer-adoptions-settle-hourly', '17 * * * *', $cron$
--     select net.http_post(
--       url := '<https://misaeng.com>/api/internal/points/answer-adoptions',
--       headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', '<INTERNAL_POINTS_SECRET>'),
--       body := '{"action":"settle"}'::jsonb
--     );
--   $cron$);

notify pgrst, 'reload schema';
