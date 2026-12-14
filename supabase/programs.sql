-- Program tracker (owner 12-14): yearly student PROGRAMS (Summer Analyst, sophomore programs, insight weeks …) at banks,
-- asset managers, hedge funds, quant / trading firms, PE, consulting. Staff keep them in ellieo-erp (Misaeng → Jobs →
-- Programs); misaeng-web serves /api/programs to the apps. Run once in the Supabase SQL Editor (staging first). Safe to
-- re-run. Seed rows: supabase/programs_seed_2027.sql (run after this file).
-- RLS on with no policies: only the service role (misaeng-web, ellieo-erp) reads or writes.

create extension if not exists pgcrypto;

create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  -- The Misaeng company (logo, interview reviews, visa sponsor data); null when the firm isn't in companies yet
  company_id uuid references public.companies (id) on delete set null,
  company_name text not null check (char_length(btrim(company_name)) between 1 and 80),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  category text not null default 'other' check (category in (
    'ib', 'markets', 'asset_mgmt', 'hedge_fund', 'quant', 'pe_vc', 'consulting', 'tech', 'other'
  )),
  cohort text not null default 'other' check (cohort in (
    'freshman_sophomore', 'junior_summer', 'full_time', 'mba', 'other'
  )),
  -- City names as shown ("New York", "Boston", "Washington, DC")
  locations text[] not null default '{}',
  -- Official program page (what members open) and, when different, the application page
  program_url text not null check (program_url like 'https://%'),
  apply_url text check (apply_url is null or apply_url like 'https://%'),
  status text not null default 'unknown' check (status in ('open', 'opening_soon', 'closed', 'unknown')),
  -- Only dates stated on the official page (or by the firm); *_estimated = staff estimate, shown as "expected"
  opens_on date,
  opens_on_estimated boolean not null default false,
  closes_on date,
  closes_on_estimated boolean not null default false,
  season_year int not null check (season_year between 2020 and 2100),
  last_checked_at timestamptz,
  status_source text check (status_source is null or status_source in ('auto_check', 'staff', 'member_report')),
  -- Optional, factual only ("The firm states it does not sponsor visas for this program"); never a legal judgement
  visa_note text check (visa_note is null or char_length(visa_note) <= 400),
  -- "Check now" result (admin only): what the page showed, and a proposal staff accept when the check wasn't sure
  check_result jsonb,
  proposed_status text check (proposed_status is null or proposed_status in ('open', 'opening_soon', 'closed', 'unknown')),
  proposed_reason text,
  -- One push per open: set when followers were told it opened; cleared when the program closes again
  open_notified_at timestamptz,
  -- "Show on Misaeng"
  is_active boolean not null default true,
  internal_notes text not null default '',
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists programs_live_idx on public.programs (status, closes_on) where deleted_at is null and is_active;
create index if not exists programs_company_idx on public.programs (company_id);
-- One program per firm / title / year
create unique index if not exists programs_firm_title_year_key
  on public.programs (lower(company_name), lower(title), season_year) where deleted_at is null;

-- "Notify me when it opens" (app bell). user_id = Misaeng uid
create table if not exists public.program_follows (
  user_id text not null,
  program_id uuid not null references public.programs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, program_id)
);
create index if not exists program_follows_program_idx on public.program_follows (program_id);

-- Member reports "it's open now" (with a link). Staff confirm (→ status open, followers pushed) or dismiss in the ERP.
create table if not exists public.program_reports (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  user_id text not null,
  url text check (url is null or (url like 'https://%' and char_length(url) <= 1000)),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'dismissed')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists program_reports_pending_idx on public.program_reports (created_at desc) where status = 'pending';
create index if not exists program_reports_program_idx on public.program_reports (program_id);
-- One pending report per member per program
create unique index if not exists program_reports_pending_once
  on public.program_reports (program_id, user_id) where status = 'pending';

alter table public.programs enable row level security;
alter table public.program_follows enable row level security;
alter table public.program_reports enable row level security;

grant select, insert, update, delete on public.programs, public.program_follows, public.program_reports to service_role;

notify pgrst, 'reload schema';
