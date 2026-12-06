-- Applicant interviews: request → owner confirms (run AFTER supabase/applicant_interviews.sql).
-- Run once in the Supabase SQL Editor on staging and on production, BEFORE deploying the web / ERP code that uses it.
-- Safe to re-run.
--
-- A booking now starts as status 'requested' (slot held, no calendar event). The owner confirms in the ERP
-- ('booked' + Google Calendar event with Meet) or declines ('declined', slot released). 'cancelled' stays as before.

-- 1. Allowed statuses: requested / booked / declined / cancelled (drops the old booked / cancelled check by its definition,
--    whatever its name)
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.interview_bookings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%(status = %'
  loop
    execute format('alter table public.interview_bookings drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.interview_bookings
  add constraint interview_bookings_status_check check (status in ('requested', 'booked', 'declined', 'cancelled'));
alter table public.interview_bookings alter column status set default 'requested';

-- 2. Who confirmed / declined, and the owner's optional note in the decline email
alter table public.interview_bookings add column if not exists confirmed_at timestamptz;
alter table public.interview_bookings add column if not exists confirmed_by text;
alter table public.interview_bookings add column if not exists declined_at timestamptz;
alter table public.interview_bookings add column if not exists declined_by text;
alter table public.interview_bookings add column if not exists decline_note text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.interview_bookings'::regclass and conname = 'interview_bookings_decline_note_len'
  ) then
    alter table public.interview_bookings
      add constraint interview_bookings_decline_note_len check (decline_note is null or char_length(decline_note) <= 500);
  end if;
end $$;

-- 3. A requested slot is held like a booked one: one active (requested or booked) row per slot and per applicant
create unique index if not exists interview_bookings_slot_active_uidx
  on public.interview_bookings (slot_start) where status in ('requested', 'booked');
create unique index if not exists interview_bookings_applicant_active_uidx
  on public.interview_bookings (applicant_id) where status in ('requested', 'booked');
drop index if exists public.interview_bookings_slot_booked_uidx;
drop index if exists public.interview_bookings_applicant_booked_uidx;

-- Requests tab (oldest first)
create index if not exists interview_bookings_status_updated_idx on public.interview_bookings (status, updated_at);
