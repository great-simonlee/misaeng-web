-- Internship applicant interview booking (misaeng.com/applicants + ERP → Misaeng → Applicants).
-- Run once in the Supabase SQL Editor. Safe to re-run. Written only by misaeng-web / ellieo-erp with the service role
-- key: RLS is on and there are no policies, so anon / authenticated clients cannot read or write anything.
--
-- Storage: also create a PRIVATE bucket named `applicants` (Storage → New bucket → Public OFF, 5 MB limit,
-- allowed MIME type application/pdf). Files are only ever served through short-lived signed URLs from the ERP.

create table if not exists public.applicants (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 1 and 100),
  email text not null unique check (email = lower(email)),
  email_verified_at timestamptz,
  resume_path text,
  cover_letter_path text,
  files_uploaded_at timestamptz,
  -- session after email verification (hash only), lets the page upload files and book without a login
  session_token_hash text,
  session_expires_at timestamptz,
  ip text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6-digit email codes: only a sha256 hash is stored. 10 min, 5 tries, 60 s cooldown, 5 / hour per email and per IP.
create table if not exists public.applicant_email_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  ip text,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.interview_bookings (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants (id) on delete cascade,
  slot_start timestamptz not null,
  status text not null default 'booked' check (status in ('booked', 'cancelled')),
  manage_token_hash text not null,
  cancelled_at timestamptz,
  cancelled_by text,
  -- Google Calendar event on the interviews owner's calendar (created by ellieo-erp), with its Meet link
  calendar_event_id text,
  calendar_html_link text,
  meet_url text,
  calendar_status text not null default 'pending' check (calendar_status in ('pending', 'created', 'failed', 'deleted')),
  calendar_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Re-run safety for databases that got an earlier version of this file
alter table public.interview_bookings add column if not exists calendar_event_id text;
alter table public.interview_bookings add column if not exists calendar_html_link text;
alter table public.interview_bookings add column if not exists meet_url text;
alter table public.interview_bookings add column if not exists calendar_status text not null default 'pending';
alter table public.interview_bookings add column if not exists calendar_error text;

create table if not exists public.interview_blocked_slots (
  slot_start timestamptz primary key,
  note text check (note is null or char_length(note) <= 200),
  created_by text,
  created_at timestamptz not null default now()
);

-- Double booking is impossible: one active booking per slot, one active booking per applicant
create unique index if not exists interview_bookings_slot_booked_uidx
  on public.interview_bookings (slot_start) where status = 'booked';
create unique index if not exists interview_bookings_applicant_booked_uidx
  on public.interview_bookings (applicant_id) where status = 'booked';
create unique index if not exists interview_bookings_manage_token_uidx on public.interview_bookings (manage_token_hash);
create index if not exists interview_bookings_slot_idx on public.interview_bookings (slot_start desc);
create index if not exists applicant_email_codes_email_idx on public.applicant_email_codes (email, created_at desc);
create index if not exists applicant_email_codes_ip_idx on public.applicant_email_codes (ip, created_at desc);
create index if not exists applicants_session_idx on public.applicants (session_token_hash);

alter table public.applicants enable row level security;
alter table public.applicant_email_codes enable row level security;
alter table public.interview_bookings enable row level security;
alter table public.interview_blocked_slots enable row level security;

revoke all on public.applicants from anon, authenticated;
revoke all on public.applicant_email_codes from anon, authenticated;
revoke all on public.interview_bookings from anon, authenticated;
revoke all on public.interview_blocked_slots from anon, authenticated;

grant select, insert, update, delete on public.applicants to service_role;
grant select, insert, update, delete on public.applicant_email_codes to service_role;
grant select, insert, update, delete on public.interview_bookings to service_role;
grant select, insert, update, delete on public.interview_blocked_slots to service_role;

-- Private bucket (same as creating it in the dashboard; skipped when it exists)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('applicants', 'applicants', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;
