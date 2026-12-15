-- Review quality + review rewards (owner 2026-12-15): the AI check before posting an interview / visa review, its
-- score stored on the review (server only, never public) and the Premium rewards it decides.
-- Written by misaeng-web only (service role): src/lib/reviewQuality/*. Read by ellieo-erp through misaeng-web's
-- /api/internal/review-rewards (Misaeng → Premium → Review rewards).
-- Until this runs: reviews post normally (minimum bar + AI check still work), nothing is stored and nothing is granted.
-- Run in the Supabase SQL Editor — staging (okmppnhiwzlnfarosvds) first, then prod. Safe to re-run.
-- Premium grants themselves are premium_entitlements rows (source 'gift', plan 'gift', external_id
-- 'review-reward:<review_rewards.id>'): no change to premium.sql is needed.

create extension if not exists pgcrypto;

-- 1. Every pre-post AI check (rate limits per member per day, cost tracking, linking a check to the saved review).
create table if not exists public.review_quality_checks (
  id uuid primary key default gen_random_uuid(),
  user_uid text not null,
  board text not null check (board in ('job-review', 'status')),
  text_hash text not null,          -- sha256 of the checked text (the score is reused only for the same text)
  chars integer not null default 0,
  status text not null check (status in ('ok', 'failed')),
  score smallint check (score between 1 and 5),
  model text,
  cost_usd numeric(10, 6),
  locale text,
  detail jsonb not null default '{}'::jsonb, -- specificity / usefulness / ownExperience / suggestions / tokens or the failure
  post_id text,                     -- the review it was posted as
  created_at timestamptz not null default now()
);
create index if not exists review_quality_checks_user_idx on public.review_quality_checks (user_uid, created_at desc);
create index if not exists review_quality_checks_post_idx on public.review_quality_checks (post_id);

-- 2. One row per new review × kind ('quality' = the AI score reward, 'offer' = the 합격 인증 bonus).
--    status: scoring (waiting for the score) → pending (72-hour hold) → granted → revoked, or ineligible (never pays).
create table if not exists public.review_rewards (
  id uuid primary key default gen_random_uuid(),
  post_id text not null,
  kind text not null check (kind in ('quality', 'offer')),
  user_uid text not null,
  email text,
  board text not null check (board in ('job-review', 'status')),
  company_key text,                 -- one rewarded review per company (visa reviews: per visa type) per member
  company_label text,
  score smallint check (score between 1 and 5),
  score_detail jsonb,               -- criteria, suggestions, model, cost, source (precheck | background)
  status text not null check (status in ('scoring', 'pending', 'granted', 'revoked', 'ineligible')),
  reason text,                      -- score_below_4 | not_verified | company_limit | monthly_limit | removed | hidden | deleted | policy_removed | manual
  due_at timestamptz,               -- end of the 72-hour hold
  decided_at timestamptz,
  granted_at timestamptz,
  period_start timestamptz,         -- the Premium period this reward covers (stacked after the member's current Premium)
  period_end timestamptz,
  entitlement_external_id text,     -- premium_entitlements.external_id
  revoked_at timestamptz,
  revoked_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, kind)
);
create index if not exists review_rewards_status_idx on public.review_rewards (status, due_at);
create index if not exists review_rewards_user_idx on public.review_rewards (user_uid, created_at desc);
create index if not exists review_rewards_created_idx on public.review_rewards (created_at desc);

alter table public.review_quality_checks enable row level security;
alter table public.review_rewards enable row level security;
-- No policies: anon / authenticated cannot read or write. Only the service role (misaeng-web) can.
revoke all on public.review_quality_checks from anon, authenticated;
revoke all on public.review_rewards from anon, authenticated;
grant select, insert, update, delete on public.review_quality_checks to service_role;
grant select, insert, update, delete on public.review_rewards to service_role;

notify pgrst, 'reload schema';
