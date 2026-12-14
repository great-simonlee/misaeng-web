-- Program tracker: where each program's schedule comes from (owner 12-14, "Paste page text"). Run after programs.sql
-- (staging first). Safe to re-run. ERP only — /api/programs and the apps do not read these columns.
--
--   schedule_url        the page staff open to read the program's dates (empty = the official program page)
--   schedule_source     the page the saved schedule values were read from (a pasted page, confirmed by staff)
--   schedule_source_at  when staff saved them
--   schedule_note       facts with no column of their own: a month with no day ("opens January 2027"), time zones
--   eligibility_note    who can apply, as the page states it (class year, majors, work authorization …)
--
-- The ERP works before this runs (the fields are dropped from saves until then).

alter table public.programs add column if not exists schedule_url text;
alter table public.programs add column if not exists schedule_source text;
alter table public.programs add column if not exists schedule_source_at timestamptz;
alter table public.programs add column if not exists schedule_note text;
alter table public.programs add column if not exists eligibility_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'programs_schedule_url_https') then
    alter table public.programs add constraint programs_schedule_url_https
      check (schedule_url is null or schedule_url like 'https://%');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'programs_schedule_source_https') then
    alter table public.programs add constraint programs_schedule_source_https
      check (schedule_source is null or schedule_source like 'https://%');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'programs_schedule_note_length') then
    alter table public.programs add constraint programs_schedule_note_length
      check (schedule_note is null or char_length(schedule_note) <= 600);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'programs_eligibility_note_length') then
    alter table public.programs add constraint programs_eligibility_note_length
      check (eligibility_note is null or char_length(eligibility_note) <= 600);
  end if;
end $$;

notify pgrst, 'reload schema';
