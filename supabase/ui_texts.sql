-- Fixed UI text editing + native-speaker review (owner 2026-12-13). ERP → Misaeng → Operations → Texts (Super Admin).
--
-- ui_text_catalog       every fixed string of the member app (shared/messages app.json, overrides.{ios,android}.json,
--                       zh/ja/vi web.json) and misaeng-web (src/messages/<locale>/<ns>.json), one row per (source, key),
--                       with the screen it is on and the text that is in the repo now (`base`, per locale).
--                       Rebuilt by misaeng-app shared/scripts/ui-text-catalog.mjs.
-- ui_text_values        the approved text per key + locale that differs from the repo: pending_release until
--                       shared/scripts/ui-text-bake.mjs writes it into the string files at 배포해줘, then released.
--                       Apps never read this table — texts are always baked into the app / web bundles.
-- ui_text_history       every change of an approved text (edit, approved suggestion, revert, release).
-- ui_text_review_links  per-language review links (/review/<token> on the ERP, no login).
-- ui_text_suggestions   what reviewers sent: confirm (text is right, counts as reviewed at once) or edit (a proposal
--                       the Super Admin approves or rejects).
-- ui_text_screens       screenshots per platform + locale + screen, with the box of every text key on it.
--
-- Run once on staging and once on production (SQL Editor). Safe to re-run.
-- Written only by ellieo-erp with the service role key: RLS on, no policies.

create table if not exists public.ui_text_catalog (
  id text primary key,                                   -- '<source>:<key>', e.g. 'app:tabs.home', 'web:common.actions.save'
  source text not null check (source in ('app', 'web', 'ios', 'android')),
  key text not null,
  screen text not null,                                  -- 'Onboarding › Sign-up flow'
  screen_order int not null default 1000,                -- review priority: lower first
  location text,                                         -- where on the screen / which file uses it
  usages text[] not null default '{}',                   -- 'iOS Features/Home/HomeView.swift', 'Web /[city]/credit'
  locales text[] not null default '{}',                  -- languages this key exists in
  base jsonb not null default '{}'::jsonb,               -- {ko: '…', en: '…'} = text in the repo now
  active boolean not null default true,                  -- false = key no longer in the repo
  updated_at timestamptz not null default now()
);
create index if not exists ui_text_catalog_screen_idx on public.ui_text_catalog (screen_order, screen, id);
-- ERP search over the key and every language's text
alter table public.ui_text_catalog add column if not exists search_text text
  generated always as (lower(key || ' ' || screen || ' ' || base::text)) stored;

create table if not exists public.ui_text_values (
  catalog_id text not null references public.ui_text_catalog (id) on delete cascade,
  locale text not null check (locale in ('ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th')),
  value text not null check (char_length(value) <= 20000),
  status text not null default 'pending_release' check (status in ('pending_release', 'released')),
  updated_by text,
  updated_at timestamptz not null default now(),
  released_at timestamptz,
  primary key (catalog_id, locale)
);
create index if not exists ui_text_values_status_idx on public.ui_text_values (status);

create table if not exists public.ui_text_history (
  id bigint generated always as identity primary key,
  catalog_id text not null,
  locale text not null,
  action text not null check (action in ('edit', 'approve', 'revert', 'release')),
  old_value text,
  new_value text,
  actor text,
  suggestion_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists ui_text_history_key_idx on public.ui_text_history (catalog_id, locale, created_at desc);

create table if not exists public.ui_text_review_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (char_length(token) between 20 and 80),
  locale text not null check (locale in ('ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th')),
  label text check (label is null or char_length(label) <= 100),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.ui_text_suggestions (
  id uuid primary key default gen_random_uuid(),
  catalog_id text not null references public.ui_text_catalog (id) on delete cascade,
  locale text not null check (locale in ('ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th')),
  link_id uuid references public.ui_text_review_links (id) on delete set null,
  reviewer_name text not null check (char_length(reviewer_name) between 1 and 60),
  kind text not null check (kind in ('confirm', 'edit')),
  shown_text text,                                       -- the text the reviewer saw
  proposed_text text check (proposed_text is null or char_length(proposed_text) <= 20000),
  -- confirm → 'confirmed' at once; edit → open → approved | rejected
  status text not null check (status in ('confirmed', 'open', 'approved', 'rejected')),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ui_text_suggestions_key_idx on public.ui_text_suggestions (catalog_id, locale, created_at desc);
create index if not exists ui_text_suggestions_open_idx on public.ui_text_suggestions (created_at desc) where status = 'open';
create index if not exists ui_text_suggestions_link_idx on public.ui_text_suggestions (link_id, created_at desc);

create table if not exists public.ui_text_screens (
  id text primary key,                                   -- '<platform>:<locale>:<slug>'
  platform text not null check (platform in ('ios', 'android', 'web')),
  locale text not null,
  screen text not null,                                  -- same names as ui_text_catalog.screen where possible
  slug text not null,
  screen_order int not null default 1000,
  image_path text not null,                              -- Storage bucket ui-text-screens
  width int not null,
  height int not null,
  boxes jsonb not null default '[]'::jsonb,              -- [{id: catalog id, x, y, w, h}] in image pixels
  captured_at timestamptz not null default now()
);
create index if not exists ui_text_screens_locale_idx on public.ui_text_screens (locale, screen_order);

-- Review progress per screen + locale: keys that exist in the locale vs keys someone confirmed or whose edit was decided.
create or replace function public.ui_text_progress()
returns table (screen text, screen_order int, locale text, total bigint, reviewed bigint, open_suggestions bigint)
language sql stable
as $$
  with keys as (
    select c.id, c.screen, c.screen_order, l.locale
    from public.ui_text_catalog c, unnest(c.locales) as l(locale)
    where c.active
  ), done as (
    select distinct catalog_id, locale from public.ui_text_suggestions where status in ('confirmed', 'approved', 'rejected')
  ), waiting as (
    select catalog_id, locale, count(*) as n from public.ui_text_suggestions where status = 'open' group by 1, 2
  )
  select k.screen, min(k.screen_order)::int, k.locale, count(*),
         count(d.catalog_id), coalesce(sum(o.n), 0)::bigint
  from keys k
  left join done d on d.catalog_id = k.id and d.locale = k.locale
  left join waiting o on o.catalog_id = k.id and o.locale = k.locale
  group by k.screen, k.locale
$$;

alter table public.ui_text_catalog enable row level security;
alter table public.ui_text_values enable row level security;
alter table public.ui_text_history enable row level security;
alter table public.ui_text_review_links enable row level security;
alter table public.ui_text_suggestions enable row level security;
alter table public.ui_text_screens enable row level security;
revoke all on public.ui_text_catalog, public.ui_text_values, public.ui_text_history, public.ui_text_review_links,
  public.ui_text_suggestions, public.ui_text_screens from anon, authenticated;
grant select, insert, update, delete on public.ui_text_catalog, public.ui_text_values, public.ui_text_history,
  public.ui_text_review_links, public.ui_text_suggestions, public.ui_text_screens to service_role;
revoke all on function public.ui_text_progress() from public, anon, authenticated;
grant execute on function public.ui_text_progress() to service_role;

-- Screenshots (private; the ERP hands out signed URLs)
insert into storage.buckets (id, name, public) values ('ui-text-screens', 'ui-text-screens', false)
on conflict (id) do nothing;
