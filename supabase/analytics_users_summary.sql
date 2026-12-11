-- Misaeng analytics — the simple ERP "KPI" page (owner 12-10: "KPI 화면이 너무 복잡해, 중요한 수치만 + 유저별 방문 페이지 서머리").
-- Needs supabase/analytics.sql first (analytics_events, analytics_internal_uids, analytics_day_start).
--
-- analytics_top_screens(days, limit)   most used screens / pages by unique people (members + signed-out visitors)
-- analytics_users_summary(days)        one row per member active in the window: last seen, sessions, screens, top 3 pages, actions
-- analytics_user_summary(uid, days)    one member: activity per day, top pages, the latest 20 page views, actions
--
-- Internal accounts (analytics_internal_uids: the excluded list, @misaeng.com, ERP staff) are left out.
-- The per-member reads are Super Admin only in misaeng-web (/api/internal/analytics/users, /user); /user is logged in
-- analytics_timeline_views. Until this file is run, misaeng-web computes the same answers from the raw events (slower).
--
-- Run once in the Supabase SQL Editor (staging, then prod) after analytics.sql. Safe to re-run.

-- The per-member reads scan a window of time for signed-in events.
create index if not exists analytics_events_member_ts_idx on public.analytics_events (ts) where user_id is not null;

-- One name per page: web paths lose their ids (/jobs/123 → /jobs/:id) so a page is counted once.
create or replace function public.analytics_screen_key(p_screen text)
returns text
language sql
immutable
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

-- Page views: screen_viewed carries the screen in props.screen (apps) or the path (web).
create or replace function public.analytics_top_screens(p_days integer default 7, p_limit integer default 8, p_brand text default 'misaeng')
returns table (screen text, people bigint, views bigint)
language sql
stable
security definer
set search_path = public
set statement_timeout = '60s'
as $$
  select public.analytics_screen_key(coalesce(nullif(e.props->>'screen', ''), e.screen)) as screen,
    count(distinct coalesce(e.user_id, 'anon:' || e.anonymous_id)) as people,
    count(*) as views
  from public.analytics_events e
  where e.event = 'screen_viewed'
    and e.brand = p_brand
    and e.ts >= public.analytics_day_start((now() at time zone 'America/New_York')::date - (greatest(1, least(p_days, 90)) - 1))
    and (e.user_id is null or not exists (select 1 from public.analytics_internal_uids x where x.uid = e.user_id))
  group by 1
  order by 2 desc, 3 desc
  limit greatest(1, least(p_limit, 50));
$$;

-- Members active in the last p_days New York days (newest first, at most 5000).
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
set statement_timeout = '60s'
as $$
  with ev as materialized (
    select e.user_id, e.event, e.platform, e.session_id, e.ts,
      case when e.event = 'screen_viewed'
        then public.analytics_screen_key(coalesce(nullif(e.props->>'screen', ''), e.screen)) end as screen_key
    from public.analytics_events e
    where e.user_id is not null
      and e.brand = p_brand
      and e.platform <> 'server'
      and e.ts >= public.analytics_day_start((now() at time zone 'America/New_York')::date - (greatest(1, least(p_days, 31)) - 1))
      and not exists (select 1 from public.analytics_internal_uids x where x.uid = e.user_id)
  ),
  per_user as (
    select ev.user_id,
      mode() within group (order by ev.platform) as platform,
      max(ev.ts) as last_seen,
      count(distinct ev.session_id) filter (where coalesce(ev.session_id, '') <> '') as sessions,
      count(*) filter (where ev.event = 'screen_viewed') as screens,
      count(*) as events,
      count(distinct (ev.ts at time zone 'America/New_York')::date) as active_days,
      jsonb_strip_nulls(jsonb_build_object(
        'posts', nullif(count(*) filter (where ev.event = 'post_created'), 0),
        'comments', nullif(count(*) filter (where ev.event = 'comment_created'), 0),
        'likes', nullif(count(*) filter (where ev.event = 'post_liked'), 0),
        'saves', nullif(count(*) filter (where ev.event = 'post_saved'), 0),
        'inquiries', nullif(count(*) filter (where ev.event = 'listing_inquiry_sent'), 0),
        'reviews', nullif(count(*) filter (where ev.event = 'review_created'), 0),
        'applies', nullif(count(*) filter (where ev.event = 'job_apply_clicked'), 0),
        'coffee_chats', nullif(count(*) filter (where ev.event = 'coffee_chat_requested'), 0),
        'searches', nullif(count(*) filter (where ev.event = 'search_performed'), 0),
        'purchases', nullif(count(*) filter (where ev.event = 'purchase_completed'), 0)
      )) as actions
    from ev
    group by ev.user_id
  ),
  screen_counts as (
    select ev.user_id, ev.screen_key, count(*) as n,
      row_number() over (partition by ev.user_id order by count(*) desc, ev.screen_key) as rn
    from ev
    where ev.screen_key is not null
    group by ev.user_id, ev.screen_key
  ),
  top3 as (
    select s.user_id, jsonb_agg(jsonb_build_object('screen', s.screen_key, 'n', s.n) order by s.rn) as top_screens
    from screen_counts s
    where s.rn <= 3
    group by s.user_id
  )
  select p.user_id, a.email, p.platform, p.last_seen, p.sessions, p.screens, p.events, p.active_days,
    coalesce(t.top_screens, '[]'::jsonb), p.actions
  from per_user p
  left join top3 t on t.user_id = p.user_id
  left join lateral (select aa.email from public.auth_accounts aa where aa.uid = p.user_id limit 1) a on true
  order by p.last_seen desc
  limit 5000;
$$;

-- One member over the last p_days New York days.
create or replace function public.analytics_user_summary(p_uid text, p_days integer default 30, p_brand text default 'misaeng')
returns jsonb
language sql
stable
security definer
set search_path = public
set statement_timeout = '30s'
as $$
  with ev as materialized (
    select e.event, e.platform, e.session_id, e.ts, e.screen, e.props,
      (e.ts at time zone 'America/New_York')::date as day,
      case when e.event = 'screen_viewed'
        then public.analytics_screen_key(coalesce(nullif(e.props->>'screen', ''), e.screen)) end as screen_key
    from public.analytics_events e
    where e.user_id = p_uid
      and e.brand = p_brand
      and e.platform <> 'server'
      and e.ts >= public.analytics_day_start((now() at time zone 'America/New_York')::date - (greatest(1, least(p_days, 90)) - 1))
  )
  select jsonb_build_object(
    'last_seen', (select max(ts) from ev),
    'sessions', (select count(distinct session_id) from ev where coalesce(session_id, '') <> ''),
    'screens', (select count(*) from ev where event = 'screen_viewed'),
    'events', (select count(*) from ev),
    'platforms', coalesce((
      select jsonb_agg(jsonb_build_object('platform', platform, 'events', n) order by n desc)
      from (select platform, count(*) as n from ev group by 1) t
    ), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'events', n, 'screens', s, 'sessions', ss) order by day)
      from (
        select day, count(*) as n, count(*) filter (where event = 'screen_viewed') as s,
          count(distinct session_id) filter (where coalesce(session_id, '') <> '') as ss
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

-- access — server (service role) only
revoke all on function public.analytics_top_screens(integer, integer, text), public.analytics_users_summary(integer, text),
  public.analytics_user_summary(text, integer, text)
  from public, anon, authenticated;
grant execute on function public.analytics_top_screens(integer, integer, text), public.analytics_users_summary(integer, text),
  public.analytics_user_summary(text, integer, text), public.analytics_screen_key(text)
  to service_role;
