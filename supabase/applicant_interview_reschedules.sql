-- Applicant interviews: reschedule history (run AFTER supabase/applicant_interviews_confirm.sql).
-- Run once in the Supabase SQL Editor on staging and on production, BEFORE deploying the web / ERP code that uses it.
-- Safe to re-run.
--
-- A confirmed interview the applicant moves stays one row (status back to 'requested' until the owner confirms the new
-- time). These columns keep where it came from:
--   confirmed_slot_start  the time last confirmed (kept while a new time waits → "Reschedule request: X → Y")
--   original_slot_start   the first confirmed time ("Original")
--   previous_slot_start   the confirmed time before the latest confirmed reschedule (the "from" in the reschedule email)
--   reschedule_count      confirmed reschedules ("Rescheduled (1)")
--   rescheduled_at        when the latest reschedule was confirmed

alter table public.interview_bookings add column if not exists confirmed_slot_start timestamptz;
alter table public.interview_bookings add column if not exists original_slot_start timestamptz;
alter table public.interview_bookings add column if not exists previous_slot_start timestamptz;
alter table public.interview_bookings add column if not exists reschedule_count integer not null default 0;
alter table public.interview_bookings add column if not exists rescheduled_at timestamptz;

-- Confirmed interviews so far: their time is the confirmed (and original) time
update public.interview_bookings
set confirmed_slot_start = slot_start
where status = 'booked' and confirmed_slot_start is null;

update public.interview_bookings
set original_slot_start = coalesce(confirmed_slot_start, slot_start)
where status = 'booked' and original_slot_start is null;

-- 2026-12-09: Jiahan Liu's interview, confirmed for Wed Dec 9 2:00 PM ET, moved to Thu Dec 10 3:00 PM ET and confirmed
-- again before these columns existed (matches nothing on staging)
update public.interview_bookings b
set original_slot_start = '2026-12-09T19:00:00Z',
    previous_slot_start = '2026-12-09T19:00:00Z',
    reschedule_count = 1,
    rescheduled_at = coalesce(b.confirmed_at, now())
from public.applicants a
where a.id = b.applicant_id
  and lower(a.email) = 'jiahanrayna@gmail.com'
  and b.status = 'booked'
  and b.slot_start = '2026-12-10T20:00:00Z'
  and b.reschedule_count = 0;
