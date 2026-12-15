-- Misaeng licensed agents: the name an agent goes by, shown next to the license name (owner 2026-12-15).
-- Run after supabase/agent_accounts.sql, on staging and prod. Idempotent (safe to run again).
--
-- preferred_name  "Simon" → every listing shows "Seunghoon (Simon) Lee" (src/lib/agents/agentDisplayName.ts): the
-- license name stays (NY 19 NYCRR 175.25 wants the licensed name on advertising), the preferred name goes in
-- parentheses after the first name. Null = the license name alone. Set by the agent (app → 부동산 에이전트 → 프로필 →
-- 수정, POST /api/agents/license/contact { action: 'preferredName' }) or by staff (ERP Members › Licensed Agents → Edit).
-- The server works before this runs: the name reads as absent and saving it answers 503 SETUP_REQUIRED (checked
-- again every minute, no restart needed).

alter table misaeng_agent_licenses add column if not exists preferred_name text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'misaeng_agent_licenses_preferred_name_check') then
    alter table misaeng_agent_licenses
      add constraint misaeng_agent_licenses_preferred_name_check
      check (
        preferred_name is null
        or (char_length(preferred_name) between 1 and 30 and preferred_name ~ '^[[:alpha:]][[:alpha:] .''-]*$')
      );
  end if;
end $$;

-- PostgREST picks up the new column.
notify pgrst, 'reload schema';

-- The owner goes by Simon (ERP Team Directory short name): his approved license → "Seunghoon (Simon) Lee".
update misaeng_agent_licenses
set preferred_name = 'Simon', updated_at = now()
where lower(contact_email) = 'simon@misaeng.com'
  and status = 'approved';
