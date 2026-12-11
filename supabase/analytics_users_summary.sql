-- Misaeng analytics — the simple ERP "KPI" page (owner 12-10: "KPI 화면이 너무 복잡해, 중요한 수치만 + 유저별 방문 페이지 서머리").
-- Needs supabase/analytics.sql first (analytics_events, metrics_daily, cohort_retention, analytics_internal_uids,
-- analytics_day_start).
--
-- analytics_kpi_page()                 everything the KPI page shows in ONE call: the nightly rows (metrics_daily, last
--                                      60 days), week-0/1 cohorts, today's numbers counted live from today's events only,
--                                      and the 8 most used screens (7 days)
-- analytics_top_screens(days, limit)   most used screens / pages by unique people (members + signed-out visitors)
-- analytics_users_summary(days)        one row per member active in the window: last seen, sessions, screens, top 3 pages, actions
-- analytics_user_summary(uid, days)    one member: activity per day, top pages, the latest 20 page views, actions
--
-- Internal accounts (analytics_internal_uids: the excluded list, @misaeng.com, ERP staff) are left out.
-- The per-member reads are Super Admin only in misaeng-web (/api/internal/analytics/users, /user); /user is logged in
-- analytics_timeline_views. Until this file is run, misaeng-web falls back to a small raw-event sample (7 days, 20k rows).
--
-- Run once in the Supabase SQL Editor (staging, then prod) after analytics.sql. Safe to re-run.
-- The index build locks inserts into analytics_events for a few seconds (a partitioned table cannot be indexed
-- CONCURRENTLY); /api/track retries, so run it any time.

-- MARK: index

-- Signed-in events by time. INCLUDE lets "who was active since X" (DAU / WAU) and today's counts read only the index.
-- (Per-member reads use the existing analytics_events_user_idx (user_id, ts desc); screen views use (event, ts).)
drop index if exists public.analytics_events_member_ts_idx; -- an earlier draft of this file
create index if not exists analytics_events_signed_ts_idx
  on public.analytics_events (ts) include (user_id, brand, event)
  where user_id is not null;

-- MARK: helpers

-- One name per page: web paths lose their ids (/jobs/123 → /jobs/:id) so a page is counted once.
create or replace function public.analytics_screen_key(p_screen text)
returns text
language sql
immutable
parallel safe
as $$
  select left(
    regexp_replace(
      coalesce(nullif(btrim(p_screen), ''), 'unknown'),
      '/([0-9a-fA-F]{8}-[0-9a-fA-F-]{27,}|[0-9]{3,}|[A-Za-z0-9_-]{20,})(?=/|$)',
      '/:id',
      'g'
    ),
    120
  );
$$;

-- MARK: top screens

-- Page views: screen_viewed carries the screen in props.screen (apps) or the path (web). Rows are first grouped by the
-- raw screen + viewer, so the regex runs once per distinct raw screen, not once per view.
create or replace function public.analytics_top_screens(p_days integer default 7, p_limit integer default 8, p_brand text default 'misaeng')
returns table (screen text, people bigint, views bigint)
language sql
stable
security definer
set search_path = public
set work_mem = '32MB'
as $$
  with raw as (
    select coalesce(nullif(e.props->>'screen', ''), e.screen, '') as raw_screen,
      e.user_id,
      coalesce(e.user_id, 'anon:' || e.anonymous_id) as viewer,
      count(*) as n
    from public.analytics_events e
    where e.event = 'screen_viewed'
      and e.ts >= public.analytics_day_start((now() at time zone 'America/New_York')::date - (greatest(1, least(p_days, 90)) - 1))
      and e.brand = p_brand
    group by 1, 2, 3
  ),
  internal as materialized (
    select uid from public.analytics_internal_uids
  ),
  keys as (
    select r.raw_screen, public.analytics_screen_key(r.raw_screen) as screen
    from (select distinct raw_screen from raw) r
  )
  select k.screen, count(distinct r.viewer) as people, sum(r.n)::bigint as views
  from raw r
  join keys k on k.raw_screen = r.raw_screen
  where r.user_id is null or not exists (select 1 from internal x where x.uid = r.user_id)
  group by k.screen
  order by 2 desc, 3 desc, 1
  limit greatest(1, least(p_limit, 50));
$$;

-- MARK: KPI page (one round trip)

-- Days already in metrics_daily come from there. Today (and yesterday, until the nightly rollup has written it) is
-- counted live from those days' events only — the same rules as analytics_rollup (signed-in, not internal).
create or replace function public.analytics_kpi_page(p_brand text default 'misaeng')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
set work_mem = '32MB'
as $$
declare
  v_today date := (now() at time zone 'America/New_York')::date;
  v_live_from date;
  v_metrics jsonb;
  v_live jsonb;
  v_cohorts jsonb;
  v_screens jsonb;
begin
  v_live_from := case
    when exists (
      select 1 from public.metrics_daily m
      where m.day = v_today - 1 and m.brand = p_brand and m.platform = 'all' and m.metric = 'dau'
    ) then v_today
    else v_today - 1
  end;

  select coalesce(jsonb_agg(jsonb_build_object('day', m.day, 'metric', m.metric, 'value', m.value) order by m.day), '[]'::jsonb)
    into v_metrics
  from public.metrics_daily m
  where m.brand = p_brand
    and m.platform = 'all'
    and m.day >= v_today - 60
    and m.day < v_live_from
    and m.metric in ('dau', 'wau', 'signups', 'push_opens', 'purchases');

  -- live: one index-only pass over the last 8 days of signed-in events
  with ev as (
    select e.user_id, e.event, (e.ts at time zone 'America/New_York')::date as day
    from public.analytics_events e
    where e.user_id is not null
      and e.ts >= public.analytics_day_start(least(v_live_from, v_today - 7))
      and e.brand = p_brand
  ),
  internal as materialized (
    select uid from public.analytics_internal_uids
  ),
  per_user_day as (
    select ev.user_id, ev.day,
      bool_or(ev.event = 'signup_completed') as signed_up,
      count(*) filter (where ev.event = 'push_opened') as push_opens,
      count(*) filter (where ev.event = 'purchase_completed') as purchases
    from ev
    group by ev.user_id, ev.day
  ),
  kept as (
    select p.* from per_user_day p
    where not exists (select 1 from internal x where x.uid = p.user_id)
  ),
  days as (
    select d::date as day from generate_series(v_live_from::timestamp, v_today::timestamp, interval '1 day') d
  ),
  daily as (
    select d.day,
      (select count(*) from kept k where k.day = d.day) as dau,
      (select count(distinct k.user_id) from kept k where k.day between d.day - 6 and d.day) as wau,
      (select count(*) from kept k where k.day = d.day and k.signed_up) as signups,
      (select coalesce(sum(k.push_opens), 0) from kept k where k.day = d.day) as push_opens,
      (select coalesce(sum(k.purchases), 0) from kept k where k.day = d.day) as purchases
    from days d
  )
  select coalesce(jsonb_agg(jsonb_build_object('day', x.day, 'metric', x.metric, 'value', x.value) order by x.day), '[]'::jsonb)
    into v_live
  from daily
  cross join lateral (values
    (daily.day, 'dau', daily.dau::numeric), (daily.day, 'wau', daily.wau::numeric), (daily.day, 'signups', daily.signups::numeric),
    (daily.day, 'push_opens', daily.push_opens::numeric), (daily.day, 'purchases', daily.purchases::numeric)
  ) as x(day, metric, value);

  select coalesce(jsonb_agg(jsonb_build_object('cohort_week', c.cohort_week, 'week_n', c.week_n, 'users', c.users, 'retained', c.retained)
    order by c.cohort_week, c.week_n), '[]'::jsonb)
    into v_cohorts
  from public.cohort_retention c
  where c.brand = p_brand and c.week_n in (0, 1) and c.cohort_week >= v_today - 7 * 14;

  select coalesce(jsonb_agg(jsonb_build_object('screen', s.screen, 'people', s.people, 'views', s.views)), '[]'::jsonb)
    into v_screens
  from public.analytics_top_screens(7, 8, p_brand) s;

  return jsonb_build_object(
    'today', v_today,
    'live_from', v_live_from,
    'metrics', v_metrics || v_live,
    'cohorts', v_cohorts,
    'top_screens', v_screens
  );
end;
$$;

-- MARK: members

-- Members active in the last p_days New York days (newest first, at most 5000). Events are grouped per member, day,
-- session and raw screen once; every number below is read from that much smaller set.
create or replace function public.analytics_users_summary(p_days integer default 7, p_brand text default 'misaeng')
returns table (
  user_id text,
  email text,
  platform text,
  last_seen timestamptz,
  sessions bigint,
  screens bigint,
  events bigint,
  active_days bigint,
  top_screens jsonb,
  actions jsonb
)
language sql
stable
security definer
set search_path = public
set work_mem = '32MB'
as $$
  with g as materialized (
    select e.user_id,
      (e.ts at time zone 'America/New_York')::date as day,
      e.platform,
      nullif(e.session_id, '') as session_id,
      case when e.event = 'screen_viewed' then coalesce(nullif(e.props->>'screen', ''), e.screen) end as raw_screen,
      e.event,
      count(*) as n,
      max(e.ts) as last_ts
    from public.analytics_events e
    where e.user_id is not null
      and e.ts >= public.analytics_day_start((now() at time zone 'America/New_York')::date - (greatest(1, least(p_days, 31)) - 1))
      and e.brand = p_brand
      and e.platform <> 'server'
    group by 1, 2, 3, 4, 5, 6
  ),
  internal as materialized (
    select uid from public.analytics_internal_uids
  ),
  per_user as (
    select g.user_id,
      max(g.last_ts) as last_seen,
      count(distinct g.session_id) as sessions,
      sum(g.n) filter (where g.event = 'screen_viewed')::bigint as screens,
      sum(g.n)::bigint as events,
      count(distinct g.day) as active_days,
      jsonb_strip_nulls(jsonb_build_object(
        'posts', nullif(sum(g.n) filter (where g.event = 'post_created'), 0),
        'comments', nullif(sum(g.n) filter (where g.event = 'comment_created'), 0),
        'likes', nullif(sum(g.n) filter (where g.event = 'post_liked'), 0),
        'saves', nullif(sum(g.n) filter (where g.event = 'post_saved'), 0),
        'inquiries', nullif(sum(g.n) filter (where g.event = 'listing_inquiry_sent'), 0),
        'reviews', nullif(sum(g.n) filter (where g.event = 'review_created'), 0),
        'applies', nullif(sum(g.n) filter (where g.event = 'job_apply_clicked'), 0),
        'coffee_chats', nullif(sum(g.n) filter (where g.event = 'coffee_chat_requested'), 0),
        'searches', nullif(sum(g.n) filter (where g.event = 'search_performed'), 0),
        'purchases', nullif(sum(g.n) filter (where g.event = 'purchase_completed'), 0)
      )) as actions
    from g
    where not exists (select 1 from internal x where x.uid = g.user_id)
    group by g.user_id
  ),
  top_platform as (
    select distinct on (g.user_id) g.user_id, g.platform
    from g
    group by g.user_id, g.platform
    order by g.user_id, sum(g.n) desc, g.platform
  ),
  keys as (
    select r.raw_screen, public.analytics_screen_key(r.raw_screen) as screen
    from (select distinct g.raw_screen from g where g.raw_screen is not null) r
  ),
  screen_counts as (
    select g.user_id, k.screen, sum(g.n) as n,
      row_number() over (partition by g.user_id order by sum(g.n) desc, k.screen) as rn
    from g
    join keys k on k.raw_screen = g.raw_screen
    group by g.user_id, k.screen
  ),
  top3 as (
    select s.user_id, jsonb_agg(jsonb_build_object('screen', s.screen, 'n', s.n) order by s.rn) as top_screens
    from screen_counts s
    where s.rn <= 3
    group by s.user_id
  )
  select p.user_id, a.email, tp.platform, p.last_seen, p.sessions, coalesce(p.screens, 0), p.events, p.active_days,
    coalesce(t.top_screens, '[]'::jsonb), p.actions
  from per_user p
  left join top_platform tp on tp.user_id = p.user_id
  left join top3 t on t.user_id = p.user_id
  left join public.auth_accounts a on a.uid = p.user_id
  order by p.last_seen desc
  limit 5000;
$$;

-- One member over the last p_days New York days (reads analytics_events_user_idx).
create or replace function public.analytics_user_summary(p_uid text, p_days integer default 30, p_brand text default 'misaeng')
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with ev as materialized (
    select e.event, e.platform, nullif(e.session_id, '') as session_id, e.ts,
      (e.ts at time zone 'America/New_York')::date as day,
      case when e.event = 'screen_viewed'
        then public.analytics_screen_key(coalesce(nullif(e.props->>'screen', ''), e.screen)) end as screen_key
    from public.analytics_events e
    where e.user_id = p_uid
      and e.ts >= public.analytics_day_start((now() at time zone 'America/New_York')::date - (greatest(1, least(p_days, 90)) - 1))
      and e.brand = p_brand
      and e.platform <> 'server'
  )
  select jsonb_build_object(
    'last_seen', (select max(ts) from ev),
    'sessions', (select count(distinct session_id) from ev),
    'screens', (select count(*) from ev where event = 'screen_viewed'),
    'events', (select count(*) from ev),
    'platforms', coalesce((
      select jsonb_agg(jsonb_build_object('platform', platform, 'events', n) order by n desc)
      from (select platform, count(*) as n from ev group by 1) t
    ), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'events', n, 'screens', s, 'sessions', ss) order by day)
      from (
        select day, count(*) as n, count(*) filter (where event = 'screen_viewed') as s, count(distinct session_id) as ss
        from ev group by day
      ) t
    ), '[]'::jsonb),
    'top_screens', coalesce((
      select jsonb_agg(jsonb_build_object('screen', screen_key, 'n', n) order by n desc, screen_key)
      from (
        select screen_key, count(*) as n from ev where screen_key is not null
        group by 1 order by 2 desc, 1 limit 10
      ) t
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('ts', ts, 'screen', screen_key, 'platform', platform) order by ts desc)
      from (select ts, screen_key, platform from ev where screen_key is not null order by ts desc limit 20) t
    ), '[]'::jsonb),
    'actions', (
      select jsonb_strip_nulls(jsonb_build_object(
        'posts', nullif(count(*) filter (where event = 'post_created'), 0),
        'comments', nullif(count(*) filter (where event = 'comment_created'), 0),
        'likes', nullif(count(*) filter (where event = 'post_liked'), 0),
        'saves', nullif(count(*) filter (where event = 'post_saved'), 0),
        'inquiries', nullif(count(*) filter (where event = 'listing_inquiry_sent'), 0),
        'reviews', nullif(count(*) filter (where event = 'review_created'), 0),
        'applies', nullif(count(*) filter (where event = 'job_apply_clicked'), 0),
        'coffee_chats', nullif(count(*) filter (where event = 'coffee_chat_requested'), 0),
        'searches', nullif(count(*) filter (where event = 'search_performed'), 0),
        'purchases', nullif(count(*) filter (where event = 'purchase_completed'), 0)
      )) from ev
    )
  );
$$;

-- MARK: access — server (service role) only

revoke all on function
  public.analytics_screen_key(text),
  public.analytics_top_screens(integer, integer, text),
  public.analytics_kpi_page(text),
  public.analytics_users_summary(integer, text),
  public.analytics_user_summary(text, integer, text)
  from public, anon, authenticated;
grant execute on function
  public.analytics_screen_key(text),
  public.analytics_top_screens(integer, integer, text),
  public.analytics_kpi_page(text),
  public.analytics_users_summary(integer, text),
  public.analytics_user_summary(text, integer, text)
  to service_role;

-- PostgREST: pick up the new functions now.
notify pgrst, 'reload schema';
