-- Misaeng (2026-12-11): 피드 질문 = 미생포인트 + 오늘의 질문 알림. Safe to re-run.
-- Run in the Supabase SQL Editor (staging first, then production). Until it runs, questions are free and the ERP
-- "오늘의 질문" section says setup is required; nothing breaks.

-- 1) Every question post's charge (free ones too, amount 0), so the 2 free questions a month stay counted after a delete.
create table if not exists public.feed_question_charges (
  post_id text primary key,
  user_id text not null,
  amount integer not null default 0,           -- 0 = one of the monthly free questions, else points spent (5)
  created_at timestamptz not null default now()
);
create index if not exists feed_question_charges_user_idx on public.feed_question_charges (user_id, created_at desc);

-- 2) 오늘의 질문: one question (or poll) per community space per evening, picked in ERP, sent 8–9 PM ET.
create table if not exists public.feed_question_picks (
  id uuid primary key default gen_random_uuid(),
  space text not null,                          -- ko | vi | ja
  post_id text not null,
  title text not null,
  body text not null default '',
  send_on date not null,                        -- New York date it goes out
  status text not null default 'scheduled',     -- scheduled | sent | cancelled | failed
  picked_by text,                               -- ERP admin email
  send_id uuid,                                 -- push_sends row once sent
  note text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
-- At most one live pick (scheduled or sent) per space per day
create unique index if not exists feed_question_picks_one_per_day
  on public.feed_question_picks (space, send_on) where status in ('scheduled', 'sent');
create index if not exists feed_question_picks_send_on_idx on public.feed_question_picks (send_on desc, created_at desc);

-- 3) The member switch "질문·투표 알림" (My → Notifications). Missing row / column = on.
alter table if exists public.push_preferences add column if not exists feed_question boolean not null default true;

alter table public.feed_question_charges enable row level security;
alter table public.feed_question_picks enable row level security;
grant select, insert, update, delete on public.feed_question_charges to service_role;
grant select, insert, update, delete on public.feed_question_picks to service_role;
