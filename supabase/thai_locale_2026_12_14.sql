-- Thai (owner 2026-12-14): the Thai community space ('th') and the app-only language 'th'.
-- Adds 'th' to every check constraint that lists the app languages:
--   message_translations.target (Translate button), ui_text_values.locale, ui_text_review_links.locale,
--   ui_text_suggestions.locale (ERP Texts page / review links).
-- Community spaces have no SQL constraint (profile JSON in Storage + post JSON), so nothing to change for them.
-- Run once in the Supabase SQL Editor (staging first, then prod). Safe to re-run.

do $$
declare
  target record;
  existing record;
begin
  for target in
    select * from (values
      ('message_translations', 'target'),
      ('ui_text_values', 'locale'),
      ('ui_text_review_links', 'locale'),
      ('ui_text_suggestions', 'locale')
    ) as t(table_name, column_name)
  loop
    if to_regclass('public.' || target.table_name) is null then
      continue;
    end if;
    -- Drop the old check on that column, whatever it is named (inline checks are <table>_<column>_check)
    for existing in
      select c.conname
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
      where c.conrelid = ('public.' || target.table_name)::regclass
        and c.contype = 'c'
        and a.attname = target.column_name
        and array_length(c.conkey, 1) = 1
    loop
      execute format('alter table public.%I drop constraint if exists %I', target.table_name, existing.conname);
    end loop;
    execute format(
      'alter table public.%I add constraint %I check (%I in (''ko'', ''en'', ''vi'', ''zh-Hans'', ''zh-Hant'', ''ja'', ''th''))',
      target.table_name, target.table_name || '_' || target.column_name || '_check', target.column_name
    );
  end loop;
end $$;
