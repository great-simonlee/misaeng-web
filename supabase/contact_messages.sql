-- Contact form inbox (misaeng.com/contact → ERP → Misaeng → Support → Contact messages), owner 2026-12-08.
-- Every message that passes the bot checks (honeypot, Turnstile, per-IP limit) is kept here, so an inquiry is never
-- lost to a failed mail. Messages the junk rules flag (several links, almost no text, digits in the name, sent in
-- under 3 s) are kept too with spam_reason set and no mail; the ERP lists them under "Spam suspected".
-- Run once on staging and once on production (SQL Editor). Safe to re-run. Until it runs, /api/contact only mails.
--
-- Written only by misaeng-web / ellieo-erp with the service role key: RLS is on and there are no policies, so anon /
-- authenticated clients cannot read or write anything.

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  brand text not null default 'misaeng' check (brand in ('misaeng', 'ellieo')),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  message text not null check (char_length(message) between 1 and 2000),
  -- null = a normal message; otherwise why it was held: links | empty | gibberish | name_digits | too_fast
  spam_reason text check (spam_reason is null or char_length(spam_reason) <= 40),
  -- new → read → replied; archived = done / hidden from the inbox
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  -- the notification mail: sent | failed | skipped (spam suspected)
  mail_status text not null default 'skipped' check (mail_status in ('sent', 'failed', 'skipped')),
  note text check (note is null or char_length(note) <= 1000),
  ip text,
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);

create index if not exists contact_messages_created_idx on public.contact_messages (created_at desc);
create index if not exists contact_messages_inbox_idx on public.contact_messages (status, created_at desc) where spam_reason is null;

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
grant select, insert, update, delete on public.contact_messages to service_role;
