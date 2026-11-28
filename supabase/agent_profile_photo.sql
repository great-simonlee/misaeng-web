-- Misaeng licensed agents: a public profile photo shown on their listings (owner 2026-11-28).
-- Run after supabase/agent_accounts.sql, on staging and prod. Idempotent (safe to run again).
--
-- profile_photo_path  path in the PUBLIC bucket misaeng-agent-listings ("agents/<uid>/profile-<ms>.jpg"). Set by the
-- agent (POST /api/agents/license/photo), cleared by DELETE. It is NOT one of the private verification photos
-- (photo_path / id_photo_path / selfie_path stay private and are deleted 30 days after the decision).
-- The server works before this runs: until the column exists the photo is simply absent (profilePhotoUrl null) and
-- POST answers 503 SETUP_REQUIRED (checked again every minute, no restart needed).

alter table misaeng_agent_licenses add column if not exists profile_photo_path text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'misaeng_agent_licenses_profile_photo_len') then
    alter table misaeng_agent_licenses
      add constraint misaeng_agent_licenses_profile_photo_len
      check (profile_photo_path is null or char_length(profile_photo_path) between 1 and 200);
  end if;
end $$;

-- PostgREST picks up the new column.
notify pgrst, 'reload schema';
