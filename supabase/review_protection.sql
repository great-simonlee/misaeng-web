-- Review data protection (owner 2026-12-15): scraping flags, company takedown requests, moderation action log.
-- Written by misaeng-web (scraping flags, takedown form, report auto-hide) and ellieo-erp (Misaeng → Reports /
-- Takedowns / Security flags) with the service role key only. Until this runs both sides keep working: misaeng-web
-- logs flags / takedowns to the server log + team mail, the ERP shows an empty list with "run review_protection.sql".
-- Run in the Supabase SQL Editor — staging (okmppnhiwzlnfarosvds) first, then prod. Safe to re-run.

create extension if not exists pgcrypto;

-- 1. Suspicious read patterns (scraping). One row per (subject, kind); repeated hits bump hit_count / last_at.
--    subject = 'uid:<uid>' for a signed-in member, 'ip:<ip>' otherwise. Never used to ban anyone automatically:
--    misaeng-web only slows the subject down for an hour; the Super Admin reviews the list in the ERP.
create table if not exists public.security_flags (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  uid text,
  email text,
  ip text,
  kind text not null,                 -- scraping
  signals text[] not null default '{}', -- burst_details | bulk_details | id_enumeration | headless_ua | no_app_headers | machine_timing | rate_limited
  detail jsonb not null default '{}'::jsonb, -- counts, sample user agent, sample post ids
  hit_count integer not null default 1,
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  note text,
  reviewed_by text,
  reviewed_at timestamptz,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  unique (subject, kind)
);
create index if not exists security_flags_status_idx on public.security_flags (status, last_at desc);
create index if not exists security_flags_uid_idx on public.security_flags (uid);

-- 2. Company / legal takedown requests (misaeng.com/legal/takedown).
create table if not exists public.legal_takedown_requests (
  id uuid primary key default gen_random_uuid(),
  brand text not null default 'misaeng',
  requester_name text not null,
  requester_email text not null,
  company text not null,
  requester_role text,
  company_domain boolean not null default false, -- the email is on a company domain (not a free mail provider)
  urls text[] not null default '{}',
  post_ids text[] not null default '{}',          -- the community posts the URLs point at
  hidden_post_ids text[] not null default '{}',   -- posts hidden pending review because of this request
  reason text not null,                           -- defamation | confidential | personal_info | copyright | other
  message text not null,
  locale text,
  ip text,
  user_agent text,
  status text not null default 'new' check (status in ('new', 'in_review', 'actioned', 'rejected')),
  resolution_note text,
  handled_by text,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists legal_takedown_requests_status_idx on public.legal_takedown_requests (status, created_at desc);

-- 3. Every moderation action on a post / comment, with its reason (ERP keep / edit request / remove / hide / restore,
--    auto-hide by reports, hide by a takedown request, author edit after an edit request).
create table if not exists public.community_moderation_log (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post', 'comment')),
  target_id text not null,
  post_id text not null,
  action text not null, -- auto_hide | takedown_hide | keep | edit_request | remove | hide | restore | author_edited
  reason text,          -- report reason / takedown reason / the moderator's reason code
  note text,
  actor text not null default 'system',
  report_id uuid,
  takedown_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists community_moderation_log_target_idx
  on public.community_moderation_log (target_type, target_id, created_at desc);
create index if not exists community_moderation_log_post_idx on public.community_moderation_log (post_id, created_at desc);

alter table public.security_flags enable row level security;
alter table public.legal_takedown_requests enable row level security;
alter table public.community_moderation_log enable row level security;
-- No policies: anon / authenticated cannot read or write. Only the service role (servers) can.
revoke all on public.security_flags from anon, authenticated;
revoke all on public.legal_takedown_requests from anon, authenticated;
revoke all on public.community_moderation_log from anon, authenticated;
grant select, insert, update, delete on public.security_flags to service_role;
grant select, insert, update, delete on public.legal_takedown_requests to service_role;
grant select, insert, update, delete on public.community_moderation_log to service_role;

notify pgrst, 'reload schema';
