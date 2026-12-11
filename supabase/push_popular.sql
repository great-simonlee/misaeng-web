-- Misaeng (2026-12-10): "오늘의 인기 글" — operator-approved popular feed post pushes (ERP → Feed picks).
-- Safe to re-run. misaeng-web treats missing columns / tables as "not set up yet" (switch reads as on, history empty,
-- sending answers 503 until this runs).

-- 1) The member switch "인기 글 알림" (My → Notifications). Missing row / column = on.
alter table if exists public.push_preferences add column if not exists popular_post boolean not null default true;

-- 2) One row per send (ERP history; open rate = push_opened events with push_type 'popular_post' + target_id = post_id)
create table if not exists public.push_sends (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                              -- popular_post
  post_id text,
  space text,                                      -- community space: ko | vi | ja
  title text not null,
  body text not null default '',
  audience_count integer not null default 0,       -- the real audience at send time
  recipient_count integer not null default 0,      -- who it was actually sent to (1 = Super Admin while in test mode)
  test_mode boolean not null default false,        -- POPULAR_PUSH_LIVE was off: only the Super Admin received it
  sent_by text,                                    -- ERP admin email
  created_at timestamptz not null default now()
);
create index if not exists push_sends_kind_idx on public.push_sends (kind, created_at desc);

-- 3) Who received each send (3-day popular-post cooldown per member, opens per send later)
create table if not exists public.push_send_recipients (
  send_id uuid not null references public.push_sends (id) on delete cascade,
  user_id text not null,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (send_id, user_id)
);
create index if not exists push_send_recipients_user_idx on public.push_send_recipients (user_id, kind, created_at desc);

alter table public.push_sends enable row level security;
alter table public.push_send_recipients enable row level security;
grant select, insert, update, delete on public.push_sends to service_role;
grant select, insert, update, delete on public.push_send_recipients to service_role;
