-- Misaeng app (2026-12-10): the OS notification permission each device reported (iOS authorizationStatus, Android
-- areNotificationsEnabled + POST_NOTIFICATIONS), sent with the push device registration at launch / foreground (at
-- most every 12 h unless it changed). Lets us count how many members can actually receive pushes (alert fatigue).
-- NULL = the app has not reported it yet (older app versions). Safe to re-run. misaeng-web works before this runs.
alter table if exists public.push_devices add column if not exists notifications_enabled boolean;
alter table if exists public.push_devices add column if not exists permission_checked_at timestamptz;

-- Example: devices that can show notifications, by platform
-- select platform, notifications_enabled, count(*) from public.push_devices group by 1, 2 order by 1, 2;
