-- Misaeng analytics — community spaces (owner 12-15: "커뮤니티별 유저 현황, 어떤 유저가 어떤 페이지의 어떤 리스팅을
-- 클릭하는지, 커뮤니티별 KPI"). Needs supabase/analytics.sql (+ analytics_users_summary.sql for the screen key helper).
--
-- Where the space comes from
--   * Profiles are Storage JSON ({uid}/profile.json, `communitySpace`), not SQL. analytics_user_space mirrors the few
--     fields analytics needs (space, nickname, verified, status). misaeng-web upserts it on every profile save
--     (space switch included) and when /api/track first sees a member on a server; scripts/analytics/
--     backfill-user-spaces.mjs fills every existing account once. space null = not picked yet → counted in 'ko'
--     (the feed they see), shown as "not picked".
--   * /api/track stamps props.space on each signed-in event (the member's picked space at that moment; nothing when not
--     picked yet). Events without it (everything before this release, signed-up-but-not-picked moments) are attributed
--     to the member's CURRENT space; members missing from analytics_user_space → 'ko'.
--   * Signed-out events count in a space only through a device linked to a member (analytics_identities); unlinked web
--     visitors are in no space (they are still in the all-space numbers).
--
-- What this file adds
--   analytics_user_space                 uid → space mirror (+ nickname, verified, status)
--   space_metrics_daily                  metrics_daily per space (same metric names + a few more), nightly
--   analytics_rollup_spaces(day)         rebuilds one New York day of space_metrics_daily
--   analytics_rollup_spaces_range(f, t)  the same for a range (run once after the backfill script)
--   analytics_spaces_nightly()           pg_cron 08:45 UTC: yesterday and the day before
--   analytics_communities_page()         ERP Communities tab: members / verified / Premium / new members per space + 60 days of metrics
--   analytics_community_detail(space, days)  one space: top screens, top content, actions, platforms
--   analytics_space_members(...)         members of one space (Super Admin only in misaeng-web)
--   analytics_activity(uid, from, before, limit)  one member's events with session ids (Super Admin only, logged)
--
-- Run order (staging, then prod; safe to re-run): this file, then analytics_more.sql again (analytics_breakdown gains
-- p_space and reads analytics_user_space), then `node scripts/analytics/backfill-user-spaces.mjs`, then
-- `select public.analytics_rollup_spaces_range(current_date - 60, current_date);` once.

-- MARK: member → space mirror

create table if not exists public.analytics_user_space (
  uid text primary key,
  space text check (space is null or space in ('ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global')),
  nickname text,
  verified boolean not null default false,
  account_type text,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists analytics_user_space_space_idx on public.analytics_user_space ((coalesce(space, 'ko')));

-- MARK: nightly per-space metrics

create table if not exists public.space_metrics_daily (
  day date not null,
  brand text not null,
  space text not null,
  platform text not null,          -- web | ios | android | all
  metric text not null,
  value numeric not null,
  primary key (day, brand, space, platform, metric)
);

-- Same people rules as analytics_rollup (signed-in, not internal); every event is counted in its effective space.
create or replace function public.analytics_rollup_spaces(p_day date)
returns void
language plpgsql
security definer
set search_path = public
set statement_timeout = '5min'
set work_mem = '32MB'
as $$
declare
  d0 timestamptz := public.analytics_day_start(p_day);
  d1 timestamptz := public.analytics_day_start(p_day + 1);
  w0 timestamptz := public.analytics_day_start(p_day - 6);
  m0 timestamptz := public.analytics_day_start(p_day - 29);
begin
  delete from public.space_metrics_daily where day = p_day;

  with internal as materialized (
    select uid from public.analytics_internal_uids
  ),
  us as materialized (
    select uid, coalesce(space, 'ko') as space from public.analytics_user_space
  ),
  ev as (
    select e.brand, e.platform, e.user_id, e.event, e.props, e.ts,
      coalesce(nullif(e.props->>'space', ''), us.space, 'ko') as space
    from public.analytics_events e
    left join us on us.uid = e.user_id
    where e.ts >= m0 and e.ts < d1 and e.user_id is not null
      and not exists (select 1 from internal x where x.uid = e.user_id)
  ),
  counts as (
    select brand, space, coalesce(platform, 'all') as platform,
      count(distinct user_id) filter (where ts >= d0) as dau,
      count(distinct user_id) filter (where ts >= w0) as wau,
      count(distinct user_id) as mau,
      count(distinct user_id) filter (where ts >= w0 and public.analytics_is_meaningful(event, props)) as active_wau,
      count(distinct user_id) filter (where ts >= w0 and public.analytics_is_engaged(event)) as engaged_wau,
      count(distinct user_id) filter (where public.analytics_is_meaningful(event, props)) as active_mau,
      count(distinct user_id) filter (where ts >= d0 and event = 'signup_completed') as signups,
      count(distinct user_id) filter (where ts >= d0 and event = 'verification_completed') as verifications,
      count(*) filter (where ts >= d0 and event = 'listing_inquiry_sent') as inquiries,
      count(*) filter (where ts >= d0 and event = 'post_created') as new_posts,
      count(*) filter (where ts >= d0 and event = 'post_created' and props->>'board' = 'feed') as feed_posts,
      count(*) filter (where ts >= d0 and event = 'comment_created') as comments,
      count(*) filter (where ts >= d0 and event = 'post_liked') as likes,
      count(*) filter (where ts >= d0 and event = 'post_saved') as saves,
      count(*) filter (where ts >= d0 and event = 'review_created') as reviews,
      count(*) filter (where ts >= d0 and event = 'purchase_completed') as purchases,
      count(*) filter (where ts >= d0 and event = 'push_opened') as push_opens,
      count(*) filter (where ts >= d0 and event = 'coffee_chat_requested') as coffee_chats,
      count(*) filter (where ts >= d0 and event = 'job_viewed') as job_views,
      count(*) filter (where ts >= d0 and event = 'job_apply_clicked') as job_applies,
      count(*) filter (where ts >= d0 and event = 'company_viewed') as company_views,
      count(*) filter (where ts >= d0 and event = 'post_viewed'
                       and props->>'post_type' in ('housing', 'roommate', 'sublet', 'market', 'food')) as listing_views,
      count(*) filter (where ts >= d0 and event = 'post_viewed'
                       and coalesce(props->>'post_type', 'community') in ('community', 'review', 'visa_news')) as post_views,
      count(*) filter (where ts >= d0 and event = 'screen_viewed') as screen_views,
      count(*) filter (where ts >= d0 and event = 'search_performed') as searches
    from ev
    group by grouping sets ((brand, space, platform), (brand, space))
  )
  insert into public.space_metrics_daily (day, brand, space, platform, metric, value)
  select p_day, c.brand, c.space, c.platform, m.metric, m.value
  from counts c
  cross join lateral (values
    ('dau', c.dau), ('wau', c.wau), ('mau', c.mau), ('active_wau', c.active_wau), ('engaged_wau', c.engaged_wau),
    ('active_mau', c.active_mau), ('signups', c.signups), ('verifications', c.verifications), ('inquiries', c.inquiries),
    ('new_posts', c.new_posts), ('feed_posts', c.feed_posts), ('comments', c.comments), ('likes', c.likes),
    ('saves', c.saves), ('reviews', c.reviews), ('purchases', c.purchases), ('push_opens', c.push_opens),
    ('coffee_chats', c.coffee_chats), ('job_views', c.job_views), ('job_applies', c.job_applies),
    ('company_views', c.company_views), ('listing_views', c.listing_views), ('post_views', c.post_views),
    ('screen_views', c.screen_views), ('searches', c.searches)
  ) as m(metric, value);

  -- D1 / D7 / D30 per space: members who signed up N days before p_day (space = the one they are in now / then)
  insert into public.space_metrics_daily (day, brand, space, platform, metric, value)
  select p_day, s.brand, coalesce(nullif(s.props->>'space', ''), us.space, 'ko'), 'all', 'd' || n.n || '_retention',
    round(count(distinct s.user_id) filter (where exists (
      select 1 from public.analytics_events r
      where r.user_id = s.user_id and r.ts >= d0 and r.ts < d1 and r.event <> 'signup_completed'
    ))::numeric / nullif(count(distinct s.user_id), 0), 4)
  from (values (1), (7), (30)) as n(n)
  join public.analytics_events s
    on s.event = 'signup_completed'
   and s.ts >= public.analytics_day_start(p_day - n.n) and s.ts < public.analytics_day_start(p_day - n.n + 1)
   and s.user_id is not null
   and not exists (select 1 from public.analytics_internal_uids x where x.uid = s.user_id)
  left join (select uid, coalesce(space, 'ko') as space from public.analytics_user_space) us on us.uid = s.user_id
  group by s.brand, 3, n.n
  having count(distinct s.user_id) > 0;
end;
$$;

create or replace function public.analytics_rollup_spaces_range(p_from date, p_to date)
returns integer
language plpgsql
security definer
set search_path = public
set statement_timeout = '30min'
as $$
declare
  d date;
  n integer := 0;
begin
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 400 then
    raise exception 'analytics_rollup_spaces_range: bad range (at most 400 days)';
  end if;
  d := p_from;
  while d <= p_to loop
    perform public.analytics_rollup_spaces(d);
    n := n + 1;
    d := d + 1;
  end loop;
  return n;
end;
$$;

create or replace function public.analytics_spaces_nightly()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
begin
  perform public.analytics_rollup_spaces(today - 2);
  perform public.analytics_rollup_spaces(today - 1);
end;
$$;

-- MARK: ERP reads

-- Members per space right now (from the mirror) + new accounts (auth_accounts.created_at) + Premium (active
-- entitlements: paid = Stripe / App Store / Play; any = also codes, gifts, staff) + 60 days of space_metrics_daily.
create or replace function public.analytics_communities_page(p_brand text default 'misaeng')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/New_York')::date;
  v_members jsonb;
  v_metrics jsonb;
  v_premium jsonb := '[]'::jsonb;
begin
  with internal as materialized (
    select uid from public.analytics_internal_uids
  ),
  m as (
    select u.uid, coalesce(u.space, 'ko') as space, u.space is null as unpicked, u.verified, a.created_at
    from public.analytics_user_space u
    left join public.auth_accounts a on a.uid = u.uid
    where coalesce(u.status, 'active') <> 'deleted'
      and not exists (select 1 from internal x where x.uid = u.uid)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'space', space, 'members', members, 'unpicked', unpicked, 'verified', verified,
      'new_1d', new_1d, 'new_7d', new_7d, 'new_30d', new_30d) order by members desc), '[]'::jsonb)
    into v_members
  from (
    select space, count(*) as members, count(*) filter (where unpicked) as unpicked,
      count(*) filter (where verified) as verified,
      count(*) filter (where created_at >= public.analytics_day_start(v_today)) as new_1d,
      count(*) filter (where created_at >= public.analytics_day_start(v_today - 6)) as new_7d,
      count(*) filter (where created_at >= public.analytics_day_start(v_today - 29)) as new_30d
    from m group by space
  ) t;

  if to_regclass('public.premium_entitlements') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('space', space, 'paid', paid, 'any', total)), '[]'::jsonb)
      from (
        select coalesce(u.space, 'ko') as space,
          count(distinct p.user_uid) filter (where p.source in ('stripe', 'apple', 'google')) as paid,
          count(distinct p.user_uid) as total
        from public.premium_entitlements p
        join public.analytics_user_space u on u.uid = p.user_uid
        where p.status in ('trialing', 'active', 'past_due')
          and (p.current_period_end is null or p.current_period_end > now())
          and coalesce(u.status, 'active') <> 'deleted'
          and not exists (select 1 from public.analytics_internal_uids x where x.uid = p.user_uid)
        group by 1
      ) t
    $q$ into v_premium;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'space', s.space, 'metric', s.metric, 'value', s.value)
    order by s.day), '[]'::jsonb)
    into v_metrics
  from public.space_metrics_daily s
  where s.brand = p_brand and s.platform = 'all' and s.day >= v_today - 60;

  return jsonb_build_object('today', v_today, 'members', v_members, 'premium', v_premium, 'metrics', v_metrics);
end;
$$;

-- One space over the last p_days New York days, from the raw events (members + devices linked to a member).
create or replace function public.analytics_community_detail(p_space text, p_days integer default 7, p_brand text default 'misaeng')
returns jsonb
language sql
stable
security definer
set search_path = public
set statement_timeout = '60s'
set work_mem = '32MB'
as $$
  with internal as materialized (
    select uid from public.analytics_internal_uids
  ),
  us as materialized (
    select uid, coalesce(space, 'ko') as space from public.analytics_user_space
  ),
  devices as materialized (
    select i.anonymous_id, i.user_id, coalesce(u.space, 'ko') as space
    from public.analytics_identities i left join us u on u.uid = i.user_id
  ),
  raw as (
    select e.ts, e.event, e.user_id, e.anonymous_id, e.platform, e.screen, e.props, nullif(e.session_id, '') as session_id,
      coalesce(e.user_id, d.user_id, 'anon:' || e.anonymous_id) as person,
      coalesce(nullif(e.props->>'space', ''),
        case when e.user_id is not null then coalesce(u.space, 'ko') else d.space end) as space
    from public.analytics_events e
    left join us u on u.uid = e.user_id
    left join devices d on e.user_id is null and d.anonymous_id = e.anonymous_id
    where e.ts >= public.analytics_day_start((now() at time zone 'America/New_York')::date - (greatest(1, least(p_days, 31)) - 1))
      and e.brand = p_brand
      and e.platform <> 'server'
      and coalesce(e.user_id, d.user_id) is not null
      and not exists (select 1 from internal x where x.uid = coalesce(e.user_id, d.user_id))
  ),
  ev as materialized (
    select * from raw where space = p_space
  ),
  views as (
    select
      case event
        when 'post_viewed' then coalesce(nullif(props->>'post_type', ''), 'community')
        when 'company_viewed' then 'company'
        else 'job'
      end as target_type,
      coalesce(props->>'post_id', props->>'company_id', props->>'job_id') as target_id,
      person,
      case when (props->>'dwell_ms') ~ '^\d+$' then least((props->>'dwell_ms')::bigint, 3600000) end as dwell
    from ev
    where event in ('post_viewed', 'company_viewed', 'job_viewed')
  )
  select jsonb_build_object(
    'space', p_space,
    'days', greatest(1, least(p_days, 31)),
    'totals', (
      select jsonb_build_object('events', count(*), 'members', count(distinct person),
        'sessions', count(distinct session_id)) from ev
    ),
    'platforms', coalesce((
      select jsonb_agg(jsonb_build_object('platform', platform, 'members', people, 'events', n) order by people desc)
      from (select platform, count(distinct person) as people, count(*) as n from ev group by 1) t
    ), '[]'::jsonb),
    'screens', coalesce((
      select jsonb_agg(jsonb_build_object('screen', screen, 'people', people, 'views', n) order by people desc, n desc)
      from (
        select public.analytics_screen_key(coalesce(nullif(props->>'screen', ''), screen)) as screen,
          count(distinct person) as people, count(*) as n
        from ev where event = 'screen_viewed'
        group by 1 order by 2 desc, 3 desc limit 20
      ) t
    ), '[]'::jsonb),
    'content_types', coalesce((
      select jsonb_agg(jsonb_build_object('type', target_type, 'views', n, 'people', people, 'items', items) order by n desc)
      from (
        select target_type, count(*) as n, count(distinct person) as people, count(distinct target_id) as items
        from views group by 1
      ) t
    ), '[]'::jsonb),
    'top_content', coalesce((
      select jsonb_agg(jsonb_build_object('type', target_type, 'id', target_id, 'views', n, 'people', people, 'avg_dwell_ms', dwell)
        order by target_type, n desc)
      from (
        select *, row_number() over (partition by target_type order by n desc, people desc) as rk
        from (
          select target_type, target_id, count(*) as n, count(distinct person) as people, avg(dwell)::integer as dwell
          from views where coalesce(target_id, '') <> ''
          group by 1, 2
        ) g
      ) r where rk <= 10
    ), '[]'::jsonb),
    'actions', (
      select jsonb_build_object(
        'posts', count(*) filter (where event = 'post_created'),
        'feed_posts', count(*) filter (where event = 'post_created' and props->>'board' = 'feed'),
        'comments', count(*) filter (where event = 'comment_created'),
        'likes', count(*) filter (where event = 'post_liked'),
        'saves', count(*) filter (where event = 'post_saved'),
        'inquiries', count(*) filter (where event = 'listing_inquiry_sent'),
        'job_views', count(*) filter (where event = 'job_viewed'),
        'job_applies', count(*) filter (where event = 'job_apply_clicked'),
        'job_appliers', count(distinct person) filter (where event = 'job_apply_clicked'),
        'company_views', count(*) filter (where event = 'company_viewed'),
        'company_follows', count(*) filter (where event = 'company_followed'),
        'reviews', count(*) filter (where event = 'review_created'),
        'searches', count(*) filter (where event = 'search_performed'),
        'push_opens', count(*) filter (where event = 'push_opened'),
        'purchases', count(*) filter (where event = 'purchase_completed'),
        'coffee_chats', count(*) filter (where event = 'coffee_chat_requested')
      ) from ev
    ),
    'posts_by_board', coalesce((
      select jsonb_agg(jsonb_build_object('board', board, 'posts', n) order by n desc)
      from (select coalesce(nullif(props->>'board', ''), props->>'post_type', 'unknown') as board, count(*) as n
            from ev where event = 'post_created' group by 1) t
    ), '[]'::jsonb),
    'searches', coalesce((
      select jsonb_agg(jsonb_build_object('query', q, 'board', board, 'searches', n) order by n desc)
      from (
        select left(lower(btrim(props->>'query')), 200) as q, coalesce(nullif(props->>'board', ''), 'all') as board, count(*) as n
        from ev where event = 'search_performed' and coalesce(btrim(props->>'query'), '') <> ''
        group by 1, 2 order by 3 desc limit 10
      ) t
    ), '[]'::jsonb)
  );
$$;

-- Members of one space (internal accounts left out), with sign-up time, last activity and events in 7 days.
-- p_sort: last_seen | signup | events | nickname.
create or replace function public.analytics_space_members(
  p_space text,
  p_q text default '',
  p_sort text default 'last_seen',
  p_offset integer default 0,
  p_limit integer default 50,
  p_brand text default 'misaeng'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
set statement_timeout = '60s'
set work_mem = '32MB'
as $$
declare
  v_q text := lower(btrim(coalesce(p_q, '')));
  v_rows jsonb;
  v_total bigint;
  v_has_premium boolean := to_regclass('public.premium_entitlements') is not null;
  v_premium text[] := '{}';
begin
  if v_has_premium then
    execute $q$
      select coalesce(array_agg(distinct user_uid), '{}') from public.premium_entitlements
      where status in ('trialing', 'active', 'past_due') and (current_period_end is null or current_period_end > now())
        and source in ('stripe', 'apple', 'google')
    $q$ into v_premium;
  end if;

  with internal as materialized (
    select uid from public.analytics_internal_uids
  ),
  base as materialized (
    select u.uid, u.nickname, u.verified, u.space is null as unpicked, u.account_type, a.email, a.created_at as signup_at
    from public.analytics_user_space u
    left join public.auth_accounts a on a.uid = u.uid
    where coalesce(u.space, 'ko') = p_space
      and coalesce(u.status, 'active') <> 'deleted'
      and not exists (select 1 from internal x where x.uid = u.uid)
      and (v_q = '' or u.uid = btrim(p_q) or lower(coalesce(u.nickname, '')) like '%' || v_q || '%'
           or lower(coalesce(a.email, '')) like '%' || v_q || '%')
  ),
  recent as materialized (
    select e.user_id, count(*) as n7, max(e.ts) as last7
    from public.analytics_events e
    where e.user_id is not null
      and e.ts >= now() - interval '7 days'
      and e.brand = p_brand
      and e.user_id in (select uid from base)
    group by e.user_id
  ),
  rows as (
    select b.*, coalesce(r.n7, 0) as events_7d,
      coalesce(r.last7, (
        select max(x.ts) from public.analytics_events x where x.user_id = b.uid and x.ts >= now() - interval '400 days'
      )) as last_seen
    from base b left join recent r on r.user_id = b.uid
  ),
  sorted as (
    select r.*, count(*) over () as total,
      row_number() over (order by
        case when p_sort = 'signup' then extract(epoch from r.signup_at) end desc nulls last,
        case when p_sort = 'events' then r.events_7d end desc nulls last,
        case when p_sort = 'nickname' then lower(coalesce(r.nickname, '~')) end asc,
        r.last_seen desc nulls last, r.uid) as rn
    from rows r
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'uid', s.uid, 'nickname', s.nickname, 'email', s.email, 'signup_at', s.signup_at, 'last_seen', s.last_seen,
      'verified', s.verified, 'unpicked', s.unpicked, 'account_type', s.account_type, 'events_7d', s.events_7d,
      'premium', s.uid = any(v_premium)) order by s.rn), '[]'::jsonb),
    coalesce(max(s.total), 0)
    into v_rows, v_total
  from sorted s
  where s.rn > greatest(0, p_offset) and s.rn <= greatest(0, p_offset) + greatest(1, least(p_limit, 200));

  if v_total = 0 then
    select count(*) into v_total
    from public.analytics_user_space u
    left join public.auth_accounts a on a.uid = u.uid
    where coalesce(u.space, 'ko') = p_space
      and coalesce(u.status, 'active') <> 'deleted'
      and not exists (select 1 from public.analytics_internal_uids x where x.uid = u.uid)
      and (v_q = '' or u.uid = btrim(p_q) or lower(coalesce(u.nickname, '')) like '%' || v_q || '%'
           or lower(coalesce(a.email, '')) like '%' || v_q || '%');
  end if;

  return jsonb_build_object('total', v_total, 'members', v_rows);
end;
$$;

-- One member's events between p_from and p_before (newest first) with session ids, including signed-out events of a
-- linked device / browser. Read by misaeng-web /api/internal/analytics/activity (Super Admin only, every view logged).
create or replace function public.analytics_activity(
  p_uid text,
  p_from timestamptz default null,
  p_before timestamptz default null,
  p_limit integer default 300
)
returns table (ts timestamptz, event text, platform text, screen text, session_id text, props jsonb, signed_in boolean)
language sql
stable
security definer
set search_path = public
as $$
  select e.ts, e.event, e.platform, e.screen, e.session_id, e.props, e.user_id is not null
  from public.analytics_events e
  where (e.user_id = p_uid
         or (e.user_id is null and e.anonymous_id in (select anonymous_id from public.analytics_identities where user_id = p_uid)))
    and (p_from is null or e.ts >= p_from)
    and (p_before is null or e.ts < p_before)
  order by e.ts desc
  limit greatest(1, least(p_limit, 1000));
$$;

-- MARK: access — server (service role) only

alter table public.analytics_user_space enable row level security;
alter table public.space_metrics_daily enable row level security;
revoke all on public.analytics_user_space, public.space_metrics_daily from anon, authenticated;
grant select, insert, update, delete on public.analytics_user_space, public.space_metrics_daily to service_role;

revoke all on function
  public.analytics_rollup_spaces(date),
  public.analytics_rollup_spaces_range(date, date),
  public.analytics_spaces_nightly(),
  public.analytics_communities_page(text),
  public.analytics_community_detail(text, integer, text),
  public.analytics_space_members(text, text, text, integer, integer, text),
  public.analytics_activity(text, timestamptz, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function
  public.analytics_rollup_spaces(date),
  public.analytics_rollup_spaces_range(date, date),
  public.analytics_spaces_nightly(),
  public.analytics_communities_page(text),
  public.analytics_community_detail(text, integer, text),
  public.analytics_space_members(text, text, text, integer, integer, text),
  public.analytics_activity(text, timestamptz, timestamptz, integer)
  to service_role;

-- MARK: schedule (pg_cron, UTC): 08:45, after analytics-nightly (08:30)

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    if exists (select 1 from cron.job where jobname = 'analytics-spaces-nightly') then
      perform cron.unschedule('analytics-spaces-nightly');
    end if;
    perform cron.schedule('analytics-spaces-nightly', '45 8 * * *', 'select public.analytics_spaces_nightly()');
  else
    raise notice 'pg_cron is not available: run select public.analytics_spaces_nightly(); daily some other way.';
  end if;
end;
$$;

-- PostgREST: pick up the new functions now.
notify pgrst, 'reload schema';
