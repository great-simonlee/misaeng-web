-- Program tracker: automated "Check now / Check all" is opt-in per program (owner 12-14). Run after programs.sql
-- (staging first). Safe to re-run. Default OFF: staff turn it on in the ERP only after checking the firm's robots.txt
-- AND terms of use allow automated access. Off = status from staff and member reports only (Check skips it).
-- Firms whose terms ban automated access stay off (the ERP also refuses to turn them on — util/programRules.mjs).

alter table public.programs add column if not exists auto_check_allowed boolean not null default false;

notify pgrst, 'reload schema';
