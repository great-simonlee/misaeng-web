-- Program tracker: last year's opening date (owner 12-14, "Last Year Opening"). Run after programs.sql (staging first).
-- Safe to re-run. The apps show an estimate = last_opened_on + 1 year (computed by misaeng-web, never stored) for
-- programs that are not open yet. Fill: ellieo-erp program editor / CSV import, or supabase/programs_last_opened_2026.sql.
-- Only dates with a source (Wayback snapshot of the official page, the firm's own announcement, a reputable public
-- post) — never invented, never copied from third-party trackers.

alter table public.programs add column if not exists last_opened_on date;
alter table public.programs add column if not exists last_opened_source text;
alter table public.programs add column if not exists last_opened_confidence text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'programs_last_opened_source_https') then
    alter table public.programs add constraint programs_last_opened_source_https
      check (last_opened_source is null or last_opened_source like 'https://%');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'programs_last_opened_confidence_check') then
    alter table public.programs add constraint programs_last_opened_confidence_check
      check (last_opened_confidence is null or last_opened_confidence in ('high', 'medium', 'low'));
  end if;
end $$;

notify pgrst, 'reload schema';
