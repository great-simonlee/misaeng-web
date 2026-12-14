-- Message "Translate" button (owner 12-13): every translation is stored once and reused by everyone.
-- misaeng-web POST /api/translate (members, app only): kind 'support' (support_messages) / 'market'
-- (marketplace_inquiry_messages), message_id = that message's id.
-- ellieo-erp POST /api/message-translate (staff): kind 'text', message_id = sha256(target + "\n" + text).
-- Service role only (no policies). Run once in the Supabase SQL Editor. Safe to re-run.

create table if not exists public.message_translations (
  kind text not null check (kind in ('support', 'market', 'text')),
  message_id text not null,
  target text not null check (target in ('ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th')),
  translated text not null,
  model text,
  created_at timestamptz not null default now(),
  primary key (kind, message_id, target)
);

create index if not exists message_translations_created_at_idx on public.message_translations (created_at desc);

alter table public.message_translations enable row level security;

grant select, insert, update, delete on public.message_translations to service_role;
