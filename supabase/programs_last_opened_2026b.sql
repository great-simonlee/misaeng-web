-- Program tracker: last year's opening date, 2026 cycle (owner 12-15). Follow-up to programs_last_opened_2026.sql.
-- What: when each program OPENED in calendar 2026 (the 2027 season — summer 2027 internships / classes starting 2027),
-- or its most recent past opening. The apps show last_opened_on + 1 year as the estimate for the next cycle, and the
-- Premium prep reminders depend on it, so dates from the 2025 opening (two cycles old) are replaced here.
-- Sources: Internet Archive Wayback Machine snapshots of the firm's OWN program page / job posting (and the official ATS
-- posting the firm's page links to). No third-party trackers (Trackr, Adventis, WSO, compiled spreadsheets). Never invented.
-- Confidence: high = the firm prints the date (posting date / "applications will open on …") and the snapshots agree,
-- medium = last "not open" and first "open" snapshots ≤ 31 days apart, a date the firm announced in advance (opening
-- itself not captured), or a posting date found only in the page's structured data / captured long after posting;
-- low = month-level statement from the firm's page (1st of the month). First-capture-only and wide-gap dates were dropped.
-- Run order: programs.sql → programs_seed_2027.sql → programs_last_opened.sql → programs_last_opened_2026.sql → this file
-- (staging first). Safe to re-run: only rows whose last_opened_on is null or older than 2026-01-01 are updated, so staff
-- edits made for the 2026 cycle are kept. Matches the company by slug (programs.company_id → companies.slug) or by name,
-- plus the exact title.
-- Reviewed 2026-12-15 (every source opened and checked). Tool: scripts/programs/last-opened.py (season 2027, window
-- 2025-09-01 … 2026-12-15, ≥5 s between archive.org requests). Review table with the quoted evidence lines: REVIEW.md of
-- the 12-15 run (not committed).
-- Found: 11 of 107 checked (high 4, medium 6, low 1).

-- Millennium Management — 2027 Internship Program: Wayback 2026-05-20 / 06-22 "2027 Internship Program applications will open
-- in August"; 2026-08-07 "2027 Internship Program applications are now open" + FAQ "Our applications will open on August 3"
update public.programs set last_opened_on = '2026-08-03', last_opened_source = 'https://web.archive.org/web/20260807191124/https://www.mlp.com/careers/students/', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Internship Program')
  and (company_id in (select id from public.companies where slug = 'millennium') or lower(company_name) = lower('Millennium Management'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- BlackRock — 2027 Summer Internship Program (Americas): official posting (linked from the Americas students page on
-- 2026-01-16) "Date posted: Jan. 15, 2026"; the page on 2025-11-13 still showed the 2026 program
update public.programs set last_opened_on = '2026-01-15', last_opened_source = 'https://web.archive.org/web/20260204123733/https://careers.blackrock.com/job/new-york/2027-summer-internship-program-amers/45831/90628276544', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Summer Internship Program (Americas)')
  and (company_id in (select id from public.companies where slug = 'blackrock') or lower(company_name) = lower('BlackRock'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Five Rings — 2027 Summer Intern — Quantitative Trader: careers list 2026-07-21 "Summer Intern 2027 - Quantitative Trader ·
-- New York City · Posted 20-Jul-2026" (not listed on 2026-03-12)
update public.programs set last_opened_on = '2026-07-20', last_opened_source = 'https://web.archive.org/web/20260721233633/https://fiverings.com/careers/', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Summer Intern — Quantitative Trader')
  and (company_id in (select id from public.companies where slug = 'five-rings') or lower(company_name) = lower('Five Rings'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Five Rings — 2027 Campus Full Time — Quantitative Trader: careers list 2026-07-21 "Campus Full Time 2027 - Quantitative
-- Trader · New York City · Posted 20-Jul-2026" (not listed on 2026-03-12)
update public.programs set last_opened_on = '2026-07-20', last_opened_source = 'https://web.archive.org/web/20260721233633/https://fiverings.com/careers/', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Campus Full Time — Quantitative Trader')
  and (company_id in (select id from public.companies where slug = 'five-rings') or lower(company_name) = lower('Five Rings'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Two Sigma — 2027 Quant Research & Software Engineering Internships: Wayback 2026-06-16 no 2027 internship listed;
-- 2026-07-16 "2027 Internship applications are now open" (30 days)
update public.programs set last_opened_on = '2026-07-16', last_opened_source = 'https://web.archive.org/web/20260716153818/https://www.twosigma.com/careers/internships/', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Quant Research & Software Engineering Internships')
  and (company_id in (select id from public.companies where slug = 'two-sigma') or lower(company_name) = lower('Two Sigma'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Wells Fargo — 2027 Investment Banking Summer Associate Program: official posting (Wayback 2026-11-15) shows "17 Aug 2026"
-- (datePosted 2026-08-17); first capture three months later, so medium
update public.programs set last_opened_on = '2026-08-17', last_opened_source = 'https://web.archive.org/web/20261115190257/https://www.wellsfargojobs.com/en/jobs/r-568617/2027-investment-banking-summer-associate-program-early-careers/', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Investment Banking Summer Associate Program')
  and (company_id in (select id from public.companies where slug = 'wells-fargo') or lower(company_name) = lower('Wells Fargo'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Optiver — 2027 FutureFocus: Quants (Trading and Research): official posting's structured data "datePosted":"2026-11-20"
-- (first capture 2026-11-25, open with Apply)
update public.programs set last_opened_on = '2026-11-20', last_opened_source = 'https://web.archive.org/web/20261126090851/https://www.optiver.com/join-us/jobs/trading/chicago/futurefocus-quants-trading-and-research-2027/', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 FutureFocus: Quants (Trading and Research)')
  and (company_id in (select id from public.companies where slug = 'optiver') or lower(company_name) = lower('Optiver'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Optiver — 2027 FutureFocus: Tech: official posting's structured data "datePosted":"2026-11-20" (first capture 2026-12-02)
update public.programs set last_opened_on = '2026-11-20', last_opened_source = 'https://web.archive.org/web/20261202034246/https://www.optiver.com/join-us/jobs/technology/chicago/futurefocus-tech-2027/', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 FutureFocus: Tech')
  and (company_id in (select id from public.companies where slug = 'optiver') or lower(company_name) = lower('Optiver'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Optiver — 2027 QuantFocus: Performance Research: official posting's structured data "datePosted":"2026-12-04" (first
-- capture 2026-12-07, open with Apply)
update public.programs set last_opened_on = '2026-12-04', last_opened_source = 'https://web.archive.org/web/20261207042643/https://www.optiver.com/join-us/jobs/events/chicago/quantfocus-performance-research-2027/', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 QuantFocus: Performance Research')
  and (company_id in (select id from public.companies where slug = 'optiver') or lower(company_name) = lower('Optiver'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- AQR Capital Management — 2027 Greenwich Summer Internships: firm page (Wayback 2025-12-09 … 2026-08-27, unchanged)
-- "Internship applications for the coming summer will be live on our careers page beginning June 30 to mid-August";
-- 2026-08-17 "Explore our summer internship positions and apply" — announced in advance, opening itself not captured
update public.programs set last_opened_on = '2026-06-30', last_opened_source = 'https://web.archive.org/web/20260512231202/https://www.aqr.com/Our-Firm/Greenwich-Internships', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Greenwich Summer Internships')
  and (company_id in (select id from public.companies where slug = 'aqr') or lower(company_name) = lower('AQR Capital Management'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- Citi — 2027 Summer Analyst — Banking & Markets: firm page (Wayback 2026-07-15 … 2026-12-09) Summer Analyst "Start Date:
-- May-June (applications typically open in September the year prior)" — month only, so the 1st, low
update public.programs set last_opened_on = '2026-09-01', last_opened_source = 'https://web.archive.org/web/20260715212206/https://jobs.citi.com/early-career-programs-internships', last_opened_confidence = 'low', updated_at = now()
where deleted_at is null and lower(title) = lower('2027 Summer Analyst — Banking & Markets')
  and (company_id in (select id from public.companies where slug = 'citi') or lower(company_name) = lower('Citi'))
  and (last_opened_on is null or last_opened_on < '2026-01-01');

-- ── Not found / dropped in review (left as they are) ──────────────────────────────────────────────────────────────────
-- Still on the 2025 opening (no confident 2026 date):
--   Wellington Management — 2027 US Summer Internship / 2027 US Business Associate (Full-Time)  (2026-08-23 still the 2026
--     notice; 2026-10-13 "Applications for our 2027 US internships are now open … will close on Friday, October 2, 2026";
--     no capture between — 51-day gap)
--   Cornerstone Research — 2027 Summer Analyst Experience  (2026-06-13 only "Applications for 2027 will open early next year",
--     which belongs to First-Year Foundations / Sophomore Summit; no Summer Analyst evidence)
-- Dropped in review:
--   Bain & Company — 2027 Building Entrepreneurial Leaders (BEL)  (2026-07-15 "Check back later …"; 2026-11-25 "The 2027 BEL
--     applications are now open and close on November 30, 2026"; 133-day gap)
--   Accenture — 2027 Elevate to Innovate Externship / 2027 Student Leadership Program  (2026-09-07 "no longer accepting
--     registrations for the 2026 program"; 2026-11-02 "Applications are now open."; 56-day gap)
--   Accenture — 2027 Summer Analyst Program  (page only "Explore open roles")
--   Deutsche Bank — 2027 Internship Programme / 2027 Graduate Programme  (only an eligibility example changed to 2027/2028)
--   Schonfeld — 2027 Internships (New York)  ("2027 Summer Internships-Express Your Interest" appears between 2025-12-22 and
--     2026-03-14; 82-day gap, and an expression of interest)
--   Bridgewater Associates — 2027 Student Programs  (2027 Investment Associate Internship page first captured 2026-04-02 already
--     open; no capture saying it was not open yet)
--   BlackRock — 2027 MBA Internship Program (Americas)  (first capture 2026-10-09 already open; postings never captured)
--   D. E. Shaw — 2027 Quantitative Researcher Intern / 2027 Software Developer Intern  (only first captures of already-open
--     postings, 2026-12-08 / 2026-06-09; their datePosted is the render time)
--   Hudson River Trading — 2027 Algorithm Development Internship / 2027 Software Engineering Internship  (only first captures of
--     already-open postings, 2026-09-14 / 2026-07-23; no posted date)
--   Optiver — 2027 Internships — Trading, Research & Tech  (the 2027 item on the page is a Shanghai posting)
--   Five Rings — 2027 QT Connect — US  (2026-12-11 list "Posted 16-Nov-2026", not listed 2026-07-21; Five Rings re-dates
--     postings (Summer Intern 2027 went from 20-Jul to 01-Sep-2026), so the printed date may be a repost)
--   Fidelity Investments — 2027 Fidelity Summer Intern Program  (2026-06-25 "will open Fall 2026"; 2026-12-09 "Summer 2027
--     internship are now closed"; no open capture)
--   PEAK6 — 2027 Summer Internship  (page lists two internships: "beginning in July" and "in August"; which is this row unclear)
--   Citi — 2027 Pre-Internship Programs  (several programs with different months on one page)
--   Jump Trading — 2027 Students & New Grads  (2026-07-07 "We're opening 2027 roles by region, starting with the US"; no date)
--   General Atlantic, Booz Allen Hamilton  (season only: "fall and spring" / "in the fall")
--   World Bank Group — 2027 WBG Pioneers Internship — Spring/Summer Cycle  (first cycle opens January 2027; no past opening)
--   Green Climate Fund — 2027 GCF Internship Programme  (open now; opens_on 2026-12-07 is already set)
-- Every other program: JavaScript-rendered pages (Workday, Oracle, Phenom, Eightfold …), year-less copy, no captures in the
-- window, or archive.org excludes the URL (pjtpartners.wd1.myworkdayjobs.com → 403).

-- WBG Pioneers Winter/Fall (owner 12-15): exact 2026 window from the official page — "Applications for the Fall/Winter
-- Cycle will be open from July 13 to August 12, 2026." (Wayback 2026-08-01). Replaces the month-only 2026-07-01 low.
update public.programs
set last_opened_on = '2026-07-13',
    last_opened_source = 'https://web.archive.org/web/20260801023957/https://www.worldbank.org/ext/en/careers/talent-programs/wbg-pioneers',
    last_opened_confidence = 'high',
    updated_at = now()
where deleted_at is null
  and lower(title) = lower('2027 WBG Pioneers Internship — Winter/Fall Cycle')
  and (last_opened_on is null or last_opened_on = '2026-07-01');
