-- Program tracker seed: international organizations' yearly programs (owner 12-14) — internships and Young Professionals
-- / Economist programs at the World Bank Group, IMF, PAHO, OAS and IDB (Washington, DC), the UN (New York) and the Green
-- Climate Fund (Songdo, Incheon). Hand-curated: auto_check_allowed is FALSE for every row (IMF terms ban automated access;
-- the others' site terms allow personal / non-commercial use only), so status comes from staff and member reports.
-- Run AFTER supabase/programs.sql, programs_auto_check.sql and programs_last_opened.sql (staging first), in the Supabase
-- SQL Editor. Safe to re-run: rows that already exist (same firm + title + season, not deleted) are skipped, and
-- last_opened_* is only filled where it is still null, so staff edits are kept.
-- Companies: linked by slug (ERP supabase/job_boards_intl_orgs.sql: world-bank, imf, paho, oas, idb, green-climate-fund,
-- un), else by name; company_id stays null when the company row isn't there yet (re-link in the ERP editor later).
-- Sources: the organizations' own program pages, checked 2026-12-14. Pages that block scripts (403: careers.un.org/ypp,
-- oas.org, iadb.org) were not worked around; their rows rely on search-engine excerpts of the official pages and are
-- marked "confidence low/medium" on the row. No third-party trackers were used for any stored value.
-- status is 'unknown' except GCF, whose official careers portal (Oracle Recruiting) listed the 2027 intern cohort that
-- day (posted 2026-12-07, deadline 2027-01-03 23:59 KST on the postings checked). Titles carry the year of the cohort
-- whose application opens next (season_year = year in the title).
-- Not seeded (and why): IFC Global Internship Program and IFC YPP (ifc.org GIP page 301 → WBG Pioneers; YPP is one WBG
-- program now), old World Bank Bank Internship Program (page 301 → WBG Pioneers), UN Secretariat / UNICEF / UNDP /
-- UNFPA / UN Women / WFP / GGGI internships (rolling, posted one by one — the job collectors cover them), UNDP Graduate
-- Programme (not annual: two cohorts so far, next campaign unannounced), IDB research fellowships (ad hoc postings).
-- Counts: 14 programs (internships 11, entry-level 3), category 'other' (no public-sector category yet).

with v(company_slug, company_name, title, category, cohort, locations, program_url, apply_url, status, opens_on, closes_on, status_source, visa_note) as (values
  -- ── World Bank Group (Washington, DC) ──
  -- confidence high: page table "Spring/Summer Cycle — Applications January – February … Interviews March … Selection April"
  ('world-bank', 'World Bank Group', '2027 WBG Pioneers Internship — Spring/Summer Cycle', 'other', 'junior_summer', array['Washington, DC'], 'https://www.worldbank.org/ext/en/careers/talent-programs/wbg-pioneers', null::text, 'unknown', null::date, null::date, null::text, 'Program page: open to citizens of World Bank Group member countries — final-year undergraduates or master''s / PhD students, paid hourly. The page says nothing about visas.'),
  -- confidence high: same table "Winter/Fall Cycle — Applications July – August … Interviews September … Selection October"
  ('world-bank', 'World Bank Group', '2027 WBG Pioneers Internship — Winter/Fall Cycle', 'other', 'junior_summer', array['Washington, DC'], 'https://www.worldbank.org/ext/en/careers/talent-programs/wbg-pioneers', null, 'unknown', null, null, null, 'Program page: open to citizens of World Bank Group member countries — final-year undergraduates or master''s / PhD students, paid hourly. The page says nothing about visas.'),
  -- confidence high: page "Portal Opens September 1, 2026 / Deadline September 30, 2026 at 11:59 PM UTC … New cohort starts in
  -- Washington, DC in September 2027" — the next window (cohort starting 2028) is expected around September 2027
  ('world-bank', 'World Bank Group', 'Young Professionals Program (YPP) — cohort starting 2028', 'other', 'full_time', array['Washington, DC'], 'https://www.worldbank.org/ext/en/careers/talent-programs/young-professionals-program', null, 'unknown', null, null, null, 'Program page: graduate degree required (completed before the September start); all YPs start at WBG headquarters in Washington, DC with at least one country-office rotation. It mentions G-4 visas only for staff spouses and dependents.'),

  -- ── IMF (Washington, DC) — imf.org terms ban automated access: never turn auto-check on ──
  -- confidence medium: program page gives eligibility (graduate students, PhD for economics / master's for specialized
  -- internships, under 32 at entry, available in Washington, DC) but no dates; the summer-2027 window ran in late 2026
  ('imf', 'IMF', 'Fund Internship Program (FIP) — summer 2028', 'other', 'junior_summer', array['Washington, DC'], 'https://www.imf.org/en/about/careers/internship-program', null, 'unknown', null, null, null, 'Program page: graduate students only (PhD for economics internships, master''s for specialized ones), under 32 at entry, returning to studies afterwards, available to work in Washington, DC. The page says nothing about visas.'),
  -- confidence high: program page "September: Applications open … December: Applications close … September: Program starts"
  ('imf', 'IMF', 'Economist Program (EP) — class starting 2028', 'other', 'full_time', array['Washington, DC'], 'https://www.imf.org/en/about/careers/economist-program', null, 'unknown', null, null, null, 'Program page: recent PhD in economics or a related field (or within one year of completion), under 34 at entry; IMF materials state applicants must be nationals of an IMF member country. Nothing on visas.'),

  -- ── PAHO (Washington, DC headquarters + country offices) ──
  -- confidence high: program page "vacancy notices … From February to June; and From August to December"
  ('paho', 'PAHO', '2027 PAHO Internship Program — February–June window', 'other', 'junior_summer', array['Washington, DC'], 'https://www.paho.org/en/careers-paho/paho-internship-and-practicum-program-promoting-public-healths-future-leaders', null, 'unknown', null, null, null, 'Program page: Washington, DC interns must be a U.S. citizen or permanent resident or hold a valid visa with USCIS employment authorization; others must obtain a G-4 visa before starting (PAHO HR gives a supporting letter; no G-4 for dependents). Stipend paid.'),
  ('paho', 'PAHO', '2027 PAHO Internship Program — August–December window', 'other', 'junior_summer', array['Washington, DC'], 'https://www.paho.org/en/careers-paho/paho-internship-and-practicum-program-promoting-public-healths-future-leaders', null, 'unknown', null, null, null, 'Program page: Washington, DC interns must be a U.S. citizen or permanent resident or hold a valid visa with USCIS employment authorization; others must obtain a G-4 visa before starting (PAHO HR gives a supporting letter; no G-4 for dependents). Stipend paid.'),

  -- ── OAS (Washington, DC) — oas.org is behind a Cloudflare challenge (403 to scripts); confidence low ──
  -- Search excerpts of oas.org: unpaid, minimum three months, sessions starting January, June and September; past HQ
  -- windows: Winter-Spring 2023 Aug 22 – Sep 16, 2022; Fall 2024 May 20 – Jun 7, 2024; Winter-Spring 2027 deadline Sep 11, 2026
  ('oas', 'OAS', '2027 OAS Internship Program — Summer Session', 'other', 'junior_summer', array['Washington, DC'], 'https://www.oas.org/internships', null, 'unknown', null, null, null, 'OAS internship page (search excerpt, not verified on the page): unpaid; Washington, DC interns must be U.S. citizens or residents, or live in the DC area on F-1 / J-1 student visas or a G-4 dependent visa with the corresponding work permit.'),
  ('oas', 'OAS', '2027 OAS Internship Program — Fall Session', 'other', 'junior_summer', array['Washington, DC'], 'https://www.oas.org/internships', null, 'unknown', null, null, null, 'OAS internship page (search excerpt, not verified on the page): unpaid; Washington, DC interns must be U.S. citizens or residents, or live in the DC area on F-1 / J-1 student visas or a G-4 dependent visa with the corresponding work permit.'),
  ('oas', 'OAS', '2028 OAS Internship Program — Winter-Spring Session', 'other', 'junior_summer', array['Washington, DC'], 'https://www.oas.org/internships', null, 'unknown', null, null, null, 'OAS internship page (search excerpt, not verified on the page): unpaid; Washington, DC interns must be U.S. citizens or residents, or live in the DC area on F-1 / J-1 student visas or a G-4 dependent visa with the corresponding work permit.'),

  -- ── IDB (Washington, DC) — iadb.org 403 to scripts; confidence medium ──
  -- Search excerpts of the IDB students page: "Winter Internship: From January 16 to March 15; Summer Internship: From June
  -- 16 to August 15"; HQ: citizen of an IDB member country, up to three positions; IDB Invest: no citizenship restriction.
  -- jobs.iadb.org: summer-2026 HQ postings ended 3/8/2026, winter-2027 graduate postings ended 9/25/2026
  ('idb', 'Inter-American Development Bank', '2027 IDB Summer Internship Program', 'other', 'junior_summer', array['Washington, DC'], 'https://www.iadb.org/en/how-we-can-work-together/students-recent-graduates', 'https://jobs.iadb.org/', 'unknown', null, null, null, 'IDB pages: Washington, DC internships are for citizens of IDB member countries (IDB Invest positions have no citizenship restriction); paid; graduate roles need an active master''s / PhD enrollment. Nothing on visas.'),
  ('idb', 'Inter-American Development Bank', '2028 IDB Winter Internship Program', 'other', 'junior_summer', array['Washington, DC'], 'https://www.iadb.org/en/how-we-can-work-together/students-recent-graduates', 'https://jobs.iadb.org/', 'unknown', null, null, null, 'IDB pages: Washington, DC internships are for citizens of IDB member countries (IDB Invest positions have no citizenship restriction); paid; graduate roles need an active master''s / PhD enrollment. Nothing on visas.'),

  -- ── Green Climate Fund (Songdo, Incheon, Korea) ──
  -- confidence high: program page "Recruitment for our internship cohort typically begins in December each year"; interns
  -- usually start in July. Careers portal 2026-12-14: ~40 "Intern – …" postings, posted 2026-12-07 (a few 12-10 / 12-11),
  -- ExternalPostedEndDate 2027-01-03T14:59Z (= Jan 3, 23:59 KST) on the postings checked (Africa, Asia-Pacific, EECAME)
  ('green-climate-fund', 'Green Climate Fund', '2027 GCF Internship Programme', 'other', 'junior_summer', array['Songdo, Incheon'], 'https://www.greenclimate.fund/about/careers/internship-programme', 'https://jobs.greenclimate.fund/', 'open', '2026-12-07', '2027-01-03', 'staff', 'Program page: candidates of all nationalities welcome; master''s / PhD students or recent graduates; six months (extendable), USD 1,600 monthly stipend; GCF provides visa support to interns who need a visa for Korea.'),

  -- ── United Nations (New York and other duty stations) — careers.un.org/ypp 403 to scripts; confidence low ──
  -- Search excerpts of un.org / hr.un.org: held once a year, open to nationals of un- / under-represented countries (list
  -- changes yearly), bachelor's degree, 32 or younger; successful candidates get a two-year P-1 / P-2 contract.
  -- Application month has moved between cycles (April–June in 2023, October–November in 2026)
  ('un', 'United Nations', '2027 Young Professionals Programme (YPP) Examination', 'other', 'full_time', array['New York'], 'https://careers.un.org/ypp', null, 'unknown', null, null, null, 'UN pages: only nationals of the year''s participating countries (the list changes every year) may apply; at least a bachelor''s degree and 32 or younger. Nothing on visas.')
)
insert into public.programs (company_id, company_name, title, category, cohort, locations, program_url, apply_url, status, opens_on, closes_on, season_year, status_source, visa_note, auto_check_allowed, last_checked_at, created_by)
select (select c.id from public.companies c
         where c.deleted_at is null and (c.slug = v.company_slug or lower(c.name) = lower(v.company_name))
         order by (c.slug = v.company_slug) desc limit 1),
       v.company_name, v.title, v.category, v.cohort, v.locations, v.program_url, v.apply_url, v.status, v.opens_on, v.closes_on,
       coalesce(substring(v.title from '(20[0-9]{2})')::int, 2027), v.status_source, v.visa_note, false,
       case when v.status_source is not null then timestamptz '2026-12-14 12:00:00-05' end, 'seed-intl-2026-12-14'
from v
where not exists (
  select 1 from public.programs p
  where p.deleted_at is null and lower(p.company_name) = lower(v.company_name) and lower(p.title) = lower(v.title)
    and p.season_year = coalesce(substring(v.title from '(20[0-9]{2})')::int, 2027)
);

-- Rows added earlier by hand (same firm + title) keep auto-check off as well
update public.programs set auto_check_allowed = false, updated_at = now()
where deleted_at is null and auto_check_allowed
  and lower(company_name) in ('world bank group', 'imf', 'paho', 'oas', 'inter-american development bank', 'green climate fund', 'united nations');

-- ── Last year's opening (shown as last year + 1 as an estimate while a program isn't open). Only where the official page
-- (or a Wayback snapshot of it) gives the date; month-only statements use the 1st of the month with confidence 'low'. ──

-- WBG YPP: official page "Portal Opens September 1, 2026" (cohort starting September 2027)
update public.programs set last_opened_on = '2026-09-01', last_opened_source = 'https://www.worldbank.org/ext/en/careers/talent-programs/young-professionals-program', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('World Bank Group') and lower(title) = lower('Young Professionals Program (YPP) — cohort starting 2028') and last_opened_on is null;

-- WBG Pioneers Winter/Fall: Wayback 2026-05-16 of the program page: "Applications will be accepted online in July - August
-- 2026 for the Winter/Fall Cycle" (the first Pioneers cycle; month only)
update public.programs set last_opened_on = '2026-07-01', last_opened_source = 'https://web.archive.org/web/20260516122100/https://www.worldbank.org/ext/en/careers/talent-programs/wbg-pioneers', last_opened_confidence = 'low', updated_at = now()
where deleted_at is null and lower(company_name) = lower('World Bank Group') and lower(title) = lower('2027 WBG Pioneers Internship — Winter/Fall Cycle') and last_opened_on is null;

-- PAHO: program page states the two yearly windows "From February to June; and From August to December" (month only)
update public.programs set last_opened_on = '2026-02-01', last_opened_source = 'https://www.paho.org/en/careers-paho/paho-internship-and-practicum-program-promoting-public-healths-future-leaders', last_opened_confidence = 'low', updated_at = now()
where deleted_at is null and lower(company_name) = lower('PAHO') and lower(title) = lower('2027 PAHO Internship Program — February–June window') and last_opened_on is null;

update public.programs set last_opened_on = '2026-08-01', last_opened_source = 'https://www.paho.org/en/careers-paho/paho-internship-and-practicum-program-promoting-public-healths-future-leaders', last_opened_confidence = 'low', updated_at = now()
where deleted_at is null and lower(company_name) = lower('PAHO') and lower(title) = lower('2027 PAHO Internship Program — August–December window') and last_opened_on is null;

-- Left null (no dated official source reachable): WBG Pioneers Spring/Summer (first cycle is January 2027), IMF FIP,
-- IMF EP (official campus schedule still shows the 2024 cycle: opened 2024-09-26), all OAS sessions, IDB Summer / Winter,
-- UN YPP, GCF (open now; opens_on is set).
