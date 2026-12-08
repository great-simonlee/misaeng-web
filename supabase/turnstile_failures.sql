-- Cloudflare Turnstile failures on misaeng.com (owner 2026-12-08: an applicant could not get past the check and we
-- could not tell why). The browser reports the widget's error code (error / timeout / unsupported) and the server
-- records siteverify rejections with Cloudflare's error-codes. Look them up in Supabase → Table editor →
-- turnstile_failures (newest first); the codes are listed at developers.cloudflare.com/turnstile/troubleshooting/.
-- Run once on staging and once on production (SQL Editor). Safe to re-run. Until it runs, failures go to the server log.
--
-- Written only by misaeng-web with the service role key: RLS is on and there are no policies, so anon /
-- authenticated clients cannot read or write anything.

create table if not exists public.turnstile_failures (
  id bigint generated always as identity primary key,
  page text not null check (page in ('applicants', 'contact')),
  -- browser: error | timeout | unsupported (widget callbacks) · server: siteverify | missing_token | unreachable
  source text not null check (source in ('browser', 'server')),
  event text not null check (char_length(event) between 1 and 40),
  -- Turnstile error code(s), e.g. 600010 or "invalid-input-response,timeout-or-duplicate"
  codes text check (codes is null or char_length(codes) <= 200),
  ip text,
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  created_at timestamptz not null default now()
);

create index if not exists turnstile_failures_created_idx on public.turnstile_failures (created_at desc);

alter table public.turnstile_failures enable row level security;
revoke all on public.turnstile_failures from anon, authenticated;
grant select, insert, update, delete on public.turnstile_failures to service_role;
