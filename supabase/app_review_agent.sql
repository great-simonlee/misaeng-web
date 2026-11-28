-- App Review: make the review account (simon+appreview@misaeng.com) a verified Licensed Agent so Apple can open
-- Profile > 부동산 에이전트 > 크레딧 > 충전 and test the credit packs (owner 2026-11-27). Run on PROD (the reviewer uses
-- the live app); staging too if you want to test there. Safe to re-run.
--
-- 1. Approved license (sample details, expires in 1 year; no photos — staff-approved directly).
-- 2. Not in-house: the account is @misaeng.com, which would make it a staff account (monthly credits, purchases
--    blocked) — so it goes into the in-house exceptions and any in-house row is marked removed.
-- Undo after approval if you like: delete the license row with brokerage 'App Review Realty' and remove the exception.

do $$
declare
  v_email text := 'simon+appreview@misaeng.com';
  v_uid   text;
begin
  select id::text into v_uid from auth.users where lower(email) = v_email limit 1;
  if v_uid is null then
    raise exception 'Review account % not found in auth.users', v_email;
  end if;

  -- 1. Approved license (skip if one is already approved and current)
  if not exists (
    select 1 from misaeng_agent_licenses
     where user_id = v_uid and status = 'approved' and expires_on >= current_date
  ) then
    insert into misaeng_agent_licenses
      (user_id, license_number, license_type, holder_name, brokerage, contact, contact_email, contact_phone,
       applicant_expires_on, status, expires_on, reviewed_by, reviewed_at, consent_at, consent_version)
    values
      (v_uid, '10401999999', 'salesperson', 'App Review', 'App Review Realty', v_email, v_email, '(212) 555-0100',
       (current_date + interval '1 year')::date, 'approved', (current_date + interval '1 year')::date,
       'simon@misaeng.com', now(), now(), 'app-review');
  end if;

  -- 2. In-house exception (settings row created with the defaults if missing)
  insert into misaeng_settings (key, value)
  values ('in_house', jsonb_build_object('domains', jsonb_build_array('misaeng.com'),
                                         'exceptions', jsonb_build_array('simon+misaeng-qa@misaeng.com'),
                                         'monthlyCredits', 1000, 'boostSlots', 1))
  on conflict (key) do nothing;

  update misaeng_settings
     set value = jsonb_set(value, '{exceptions}',
                           coalesce(value->'exceptions', '[]'::jsonb) || to_jsonb(v_email)),
         updated_at = now(), updated_by = 'app_review_agent.sql'
   where key = 'in_house'
     and not coalesce(value->'exceptions', '[]'::jsonb) ? v_email;

  update misaeng_in_house
     set status = 'removed', removed_at = now(), removed_by = 'app_review_agent.sql',
         removed_note = 'App Review account: test account, buys credits'
   where user_id = v_uid and status = 'active';

  raise notice 'Review account % (uid %) is now an approved Licensed Agent, not in-house.', v_email, v_uid;
end $$;
