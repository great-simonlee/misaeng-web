-- Program tracker: season, posting links, check pages (owner 2026-12-15). Run after programs.sql and
-- programs_schedule_source.sql (staging first). Safe to re-run.
--
--   * season: the season the internship STARTS, same words as job_postings.intern_term ("2027-summer" → season_year
--     2027 + season 'summer'). The apps group the internship tab by season_year + season.
--   * linked_posting_id: a collected intern posting (job_postings) that IS this program's opening this year. Program =
--     parent, posting = child. Set automatically when the match is sure (link_source 'auto'), or by staff in the ERP.
--     A linked, approved posting opens the program (status open, apply link = the posting).
--   * program_posting_candidates: matches that were not sure enough → staff confirm or dismiss in the ERP.
--   * check_page_url: the page staff paste in the daily check (14:00 NY). Programs sharing one URL are checked with a
--     single paste. Null → program_url.
--   * check_skip_until: "no change" pushes the next check out (3 days near the opening, 14 days otherwise).

alter table public.programs
  add column if not exists season text not null default 'summer';

alter table public.programs
  drop constraint if exists programs_season_check;
alter table public.programs
  add constraint programs_season_check check (season in ('spring', 'summer', 'fall', 'winter'));

-- Existing rows: season from the title, else summer (the default above)
update public.programs set season = 'fall' where season = 'summer' and title ~* '\m(fall|autumn)\M';
update public.programs set season = 'winter' where season = 'summer' and title ~* '\mwinter\M';
update public.programs set season = 'spring' where season = 'summer' and title ~* '\mspring\M' and title !~* '\msummer\M';

alter table public.programs
  add column if not exists linked_posting_id uuid references public.job_postings (id) on delete set null,
  add column if not exists linked_at timestamptz,
  add column if not exists link_source text,
  add column if not exists check_page_url text,
  add column if not exists check_skip_until timestamptz;

alter table public.programs
  drop constraint if exists programs_link_source_check;
alter table public.programs
  add constraint programs_link_source_check check (link_source is null or link_source in ('auto', 'staff'));

alter table public.programs
  drop constraint if exists programs_check_page_url_check;
alter table public.programs
  add constraint programs_check_page_url_check check (check_page_url is null or check_page_url like 'https://%');

create index if not exists programs_linked_posting_idx on public.programs (linked_posting_id) where linked_posting_id is not null;
create index if not exists programs_term_idx on public.programs (season_year, season) where deleted_at is null;

create table if not exists public.program_posting_candidates (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  posting_id uuid not null references public.job_postings (id) on delete cascade,
  score numeric not null default 0,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'dismissed')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (program_id, posting_id)
);

create index if not exists program_posting_candidates_pending_idx
  on public.program_posting_candidates (created_at desc) where status = 'pending';

-- Service role only (misaeng-web, ellieo-erp), like programs
alter table public.program_posting_candidates enable row level security;
revoke all on public.program_posting_candidates from anon, authenticated;
grant select, insert, update, delete on public.program_posting_candidates to service_role;
