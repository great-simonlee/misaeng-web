-- Interview bookings keep the name typed for THAT request (owner 2026-12-08). The applicant row (one per email) takes
-- the newest name on every verification, so the ERP showed every earlier booking under the latest name. With this
-- column each booking shows its own name; bookings from before it stay empty and fall back to the applicant's name.
-- Run once on staging and once on production (SQL Editor). Safe to re-run. Until it runs, bookings are saved without
-- the name (as before) and the ERP shows the applicant's name.

alter table public.interview_bookings
  add column if not exists applicant_name text check (applicant_name is null or char_length(applicant_name) between 1 and 100);
