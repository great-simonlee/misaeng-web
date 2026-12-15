-- Accounts seen on the same phone (owner 2026-12-15). Safe to re-run. Run on staging first, then prod.
--
-- Why
--   * Reviews (면접·취업 / 비자) written in ANOTHER community space are Premium-only. A free member's own community is
--     the community of the FIRST account (earliest created) seen on their phone, so a second account made in another
--     community on the same phone does not open that community's reviews for free (src/lib/community/reviewSpaceLock*).
--   * ERP → Members (Super Admin only) flags accounts that share a phone.
--
-- Device ids (nothing new is sent by the apps — every live app version already sends both):
--   'a:<install id>'  the analytics install id (iOS: UserDefaults "analytics.anonymousId", Android: the same key in
--                     SharedPreferences) — sent as `anonymous_id` with every /api/track event; recorded when the event
--                     comes with a signed-in session. A reinstall makes a new id.
--   'p:<push token>'  the APNs / FCM token from /api/app/push/device (one per install; survives sign-out/in).
--   Web browsers are left out (shared computers would link strangers).
--
-- Written by misaeng-web with the service role key only (RLS on, no policies).

create table if not exists public.account_devices (
  device_id text not null,
  uid text not null,
  platform text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (device_id, uid)
);
create index if not exists account_devices_uid_idx on public.account_devices (uid);
alter table public.account_devices enable row level security;

-- One (device, account) sighting: keeps the first time, moves the last time.
create or replace function public.account_device_seen(p_device_id text, p_uid text, p_platform text default null)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.account_devices (device_id, uid, platform, first_seen_at, last_seen_at)
  values (p_device_id, p_uid, p_platform, now(), now())
  on conflict (device_id, uid) do update
    set last_seen_at = now(),
        platform = coalesce(excluded.platform, public.account_devices.platform);
$$;
revoke all on function public.account_device_seen(text, text, text) from public, anon, authenticated;

-- The accounts that share a phone with p_uid (p_uid included), each with the first time it was seen there.
create or replace function public.account_device_peers(p_uid text)
returns table (uid text, first_seen_at timestamptz, shared_devices int)
language sql
stable
security definer
set search_path = public
as $$
  select d2.uid, min(d2.first_seen_at), count(distinct d2.device_id)::int
  from public.account_devices d1
  join public.account_devices d2 on d2.device_id = d1.device_id
  where d1.uid = p_uid
  group by d2.uid;
$$;
revoke all on function public.account_device_peers(text) from public, anon, authenticated;

-- ERP flags: every device used by 2+ accounts, with its accounts.
create or replace function public.account_shared_devices()
returns table (device_id text, platform text, uids text[], first_seen text[])
language sql
stable
security definer
set search_path = public
as $$
  select device_id,
         max(platform),
         array_agg(uid order by first_seen_at),
         array_agg(to_char(first_seen_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') order by first_seen_at)
  from public.account_devices
  group by device_id
  having count(*) > 1;
$$;
revoke all on function public.account_shared_devices() from public, anon, authenticated;

-- MARK: backfill from what is already stored (idempotent: re-running only widens first/last seen)

-- Install ids from app events (signed-in events only)
insert into public.account_devices (device_id, uid, platform, first_seen_at, last_seen_at)
select 'a:' || anonymous_id, user_id, max(platform), min(ts), max(ts)
from public.analytics_events
where user_id is not null and user_id <> '' and anonymous_id is not null and platform in ('ios', 'android')
group by anonymous_id, user_id
on conflict (device_id, uid) do update
  set first_seen_at = least(public.account_devices.first_seen_at, excluded.first_seen_at),
      last_seen_at = greatest(public.account_devices.last_seen_at, excluded.last_seen_at);

-- Push tokens (only the current owner of each token is stored there)
insert into public.account_devices (device_id, uid, platform, first_seen_at, last_seen_at)
select 'p:' || token, user_id, platform, created_at, updated_at
from public.push_devices
where user_id is not null and user_id <> '' and coalesce(app, 'misaeng') = 'misaeng'
on conflict (device_id, uid) do update
  set first_seen_at = least(public.account_devices.first_seen_at, excluded.first_seen_at),
      last_seen_at = greatest(public.account_devices.last_seen_at, excluded.last_seen_at);
