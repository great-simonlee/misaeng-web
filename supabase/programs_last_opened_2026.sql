-- Program tracker: last year's opening date ("Last Year Opening") for the 98 seeded programs.
-- What: when each program OPENED for applications in the previous cycle (summer 2026 internships / class starting 2026,
-- i.e. mostly applications that opened in 2025). The apps show last_opened_on + 1 year as an estimate.
-- Sources, in order: Internet Archive Wayback Machine snapshots of the firm's own program page / job posting (CDX listing +
-- raw snapshots, compared "not open yet" vs "open"), then the firm's own page stating the date. No third-party trackers
-- (Trackr, Adventis, WSO, compiled spreadsheets) were used. Dates are never invented: programs with no usable evidence
-- stay null and are listed at the end.
-- Confidence: high = firm states the date, or last "not open" and first "open" snapshots ≤ 10 days apart; medium = ≤ 31
-- days apart, or the firm announced the date in advance but the opening itself was not captured; low = wider gap, or only
-- the first capture of a page/posting that was already open.
-- Run order: supabase/programs.sql → programs_seed_2027.sql → programs_last_opened.sql → this file (staging first).
-- Idempotent: only fills rows whose last_opened_on is still null, so staff edits in the ERP are kept.
-- Reviewed 2026-12-14. Tool for next year: scripts/programs/last-opened.py.
-- Found: 9 of 98 (high 7, medium 2). Every source was opened and checked in review on 2026-12-14; first-capture-only and
-- wide-gap dates were dropped to null (listed below).

-- BlackRock — 2027 Summer Internship Program (Americas): Wayback: 2025-02-12 page says the Summer Internship "Applications will open in March 2025"; 2025-03-06 shows "Apply now" → …/opp/9601-2026-Summer-Int… (opened Mar 1–6, 2025)
update public.programs set last_opened_on = '2025-03-06', last_opened_source = 'https://web.archive.org/web/20250306210728/https://careers.blackrock.com/students-and-graduates-americas', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('BlackRock') and lower(title) = lower('2027 Summer Internship Program (Americas)') and last_opened_on is null;

-- Wellington Management — 2027 US Summer Internship: Firm page (Wayback 2025-10-04): "Applications for our 2026 US internships open on Wednesday, September 10, 2025." (Apr–Aug 2025 snapshots: "open in September 2025"; 2026-02-10: 2026 programs closed)
update public.programs set last_opened_on = '2025-09-10', last_opened_source = 'https://web.archive.org/web/20251004162216/https://www.wellington.com/en/about-us/campus-programs', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Wellington Management') and lower(title) = lower('2027 US Summer Internship') and last_opened_on is null;

-- Wellington Management — 2027 US Business Associate (Full-Time): Firm page (Wayback 2025-10-04): "Applications for our 2026 US Business Associate Program open on Wednesday, September 10, 2025."
update public.programs set last_opened_on = '2025-09-10', last_opened_source = 'https://web.archive.org/web/20251004162216/https://www.wellington.com/en/about-us/campus-programs', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Wellington Management') and lower(title) = lower('2027 US Business Associate (Full-Time)') and last_opened_on is null;

-- Millennium Management — 2027 Internship Program: Wayback: 2025-07-04 "Applications for our 2025 internship programs are open"; 2025-08-03 FAQ "Our applications will open on August 1st"; 2025-08-15 "Apply now – 2026 Internship Applications are open" (date printed by the firm)
update public.programs set last_opened_on = '2025-08-01', last_opened_source = 'https://web.archive.org/web/20250815060515/https://www.mlp.com/careers/students/', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Millennium Management') and lower(title) = lower('2027 Internship Program') and last_opened_on is null;

-- Two Sigma — 2027 Quant Research & Software Engineering Internships: Wayback: 2025-07-10 no 2026 internship listed; 2025-07-12 "Quantitative Researcher - Internship [2026 Summer] / Apply Here" (2 days)
update public.programs set last_opened_on = '2025-07-12', last_opened_source = 'https://web.archive.org/web/20250712092534/https://www.twosigma.com/careers/internships/', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Two Sigma') and lower(title) = lower('2027 Quant Research & Software Engineering Internships') and last_opened_on is null;

-- Five Rings — 2027 Summer Intern — Quantitative Trader: Wayback (careers job list, 2025-07-16): "Summer Intern 2026 - Quantitative Trader · New York City · Posted 16-Jul-2025" (date printed by the firm; not listed on 2025-06-21)
update public.programs set last_opened_on = '2025-07-16', last_opened_source = 'https://web.archive.org/web/20250716151305/https://fiverings.com/careers/', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Five Rings') and lower(title) = lower('2027 Summer Intern — Quantitative Trader') and last_opened_on is null;

-- Five Rings — 2027 Campus Full Time — Quantitative Trader: Wayback (careers job list, 2025-08-11): "Campus Full Time 2026 - Quantitative Trader · New York City · Posted 04-Aug-2025" (date printed by the firm; not listed on 2025-07-16)
update public.programs set last_opened_on = '2025-08-04', last_opened_source = 'https://web.archive.org/web/20250811224540/https://fiverings.com/careers/', last_opened_confidence = 'high', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Five Rings') and lower(title) = lower('2027 Campus Full Time — Quantitative Trader') and last_opened_on is null;

-- Cornerstone Research — 2027 Summer Analyst Experience: Firm page (Wayback 2025-07-13): "Applications for 2026 Analyst roles will open on August 1, 2025." — announced in advance; next capture 2025-10-15 no longer shows the notice; the notice says Analyst roles (summer analyst assumed included)
update public.programs set last_opened_on = '2025-08-01', last_opened_source = 'https://web.archive.org/web/20250713231802/https://www.cornerstone.com/careers/analyst/', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Cornerstone Research') and lower(title) = lower('2027 Summer Analyst Experience') and last_opened_on is null;

-- Cornerstone Research — 2027 First-Year Foundations and Sophomore Summit: Firm page (Wayback 2025-10-15 and 2026-02-11): "Applications for 2026 programs will open on March 1, 2026." — announced in advance, opening itself not captured
update public.programs set last_opened_on = '2026-03-01', last_opened_source = 'https://web.archive.org/web/20260211000348/https://www.cornerstone.com/careers/analyst/', last_opened_confidence = 'medium', updated_at = now()
where deleted_at is null and lower(company_name) = lower('Cornerstone Research') and lower(title) = lower('2027 First-Year Foundations and Sophomore Summit') and last_opened_on is null;

-- ── Not found (left null) ──────────────────────────────────────────────────────────────────────────────────────────
-- Most of these pages render their programs/status with JavaScript (Workday, Oracle, Phenom, Greenhouse widgets) or keep
-- year-less "Apply now" copy, so Wayback snapshots don't show when the cycle opened; others have no captures in the window.
--   BlackRock — 2027 MBA Internship Program (Americas)  (dropped in review: 55-day gap between "will open in summer 2025" and "apply")
--   BlackRock — 2027 Quantitative Master's Internship (Americas)  (dropped in review: 55-day gap)
--   D. E. Shaw — 2027 Software Developer Intern (New York) — Summer 2027  (dropped in review: only the first capture of an already-open posting, 2025-06-17)
--   Hudson River Trading — 2027 Software Engineering Internship (C++ or Python) — Summer 2027  (dropped in review: only the first capture of an already-open posting, 2025-07-28)
--   Deutsche Bank — 2027 Graduate Programme  (dropped in review: only the global page's eligibility text changed to 2026, 2025-08-20)
--   J.P. Morgan — 2027 Investment Banking Analyst Internship
--   J.P. Morgan — 2027 Investment Banking Full-Time Analyst
--   J.P. Morgan — 2027 Winning Women Undergrad Programs
--   Bank of America — 2027 Summer Analyst — Global Corporate & Investment Banking
--   Citi — 2027 Summer Analyst — Banking & Markets
--   Citi — 2027 Pre-Internship Programs
--   Deutsche Bank — 2027 Internship Programme  (only an eligibility example changed to 2026 (2025-11-18); not evidence of the opening)
--   UBS — 2027 Summer Internship Program
--   Jefferies — 2027 Analyst Summer Internship
--   Evercore — 2027 Summer Analyst — Investment Banking
--   Centerview Partners — 2027 Summer Analyst — Investment Banking
--   PJT Partners — 2027 Summer Analyst
--   Moelis & Company — 2027 Summer Analyst — Investment Banking
--   Barclays — 2027 Summer Internship — Investment Banking
--   RBC Capital Markets — 2027 Global Investment Banking Summer Analyst
--   MUFG — 2027 Corporate Investment Banking & Global Markets Summer Analyst Program
--   Mizuho — 2027 Investment Banking Summer Analyst  (page says "Roles will be posted as they are available")
--   William Blair — 2027 Investment Banking Summer Internship
--   Piper Sandler — 2027 Investment Banking Summer Analyst
--   J.P. Morgan — 2027 Global Corporate Banking Analyst Internship
--   J.P. Morgan — 2027 Investment Banking Associate Internship
--   Morgan Stanley — 2027 Summer Analyst Programs (Students & Graduates)
--   Wells Fargo — 2027 Investment Banking Summer Associate Program
--   Lazard — 2027 Student Opportunities — Summer Analyst
--   Stifel — 2027 Summer Analyst Program
--   Citi — 2027 Full-Time Analyst Programs
--   Deutsche Bank — 2027 Insight Programmes
--   UBS — 2027 Graduate Talent Program
--   Barclays — 2027 Graduate Programmes
--   J.P. Morgan — 2027 Markets Internship
--   Bank of America — 2027 Summer Analyst — Global Markets & Global Research
--   Barclays — 2027 Summer Internship — Markets
--   RBC Capital Markets — 2027 Global Markets Sales & Trading Summer Analyst
--   J.P. Morgan — 2027 Markets Full-time Analyst
--   J.P. Morgan — 2027 Asset Management Internship
--   T. Rowe Price — 2027 Summer Internships
--   Vanguard — 2027 Student Programs & Internships
--   AllianceBernstein — 2027 Student Programs
--   Arrowstreet Capital — 2027 Summer Internship Program
--   Fidelity Investments — 2027 Fidelity Summer Intern Program  (2025-09-11 "Applications open fall 2025"; 2025-10-28 "Summer 2026 internship … now closed"; no open capture, no exact date)
--   Fidelity Investments — 2027 Asset Management Student Opportunities
--   J.P. Morgan — 2027 Asset Management Analyst Program (Full-Time)
--   Bridgewater Associates — 2027 Student Programs
--   Point72 — 2027 Internships & Early Career
--   Balyasny Asset Management — 2027 Summer Internships
--   AQR Capital Management — 2027 Greenwich Summer Internships  (page (from 2025-12) says applications "live … beginning June 30" — that is for the 2027 cycle; no 2025 capture of the page)
--   Citadel — 2027 Summer Internships
--   Citadel — 2027 Programs & Events (Discover Citadel)
--   Squarepoint Capital — 2027 Investment & Technology Internships
--   Schonfeld — 2027 Internships (New York)  (page first captured 2025-12-22 already open — says nothing about the opening)
--   Jane Street — 2027 Internships
--   Jane Street — 2027 Programs and Events (INSIGHT, FOCUS, SEE)
--   D. E. Shaw — 2027 Quantitative Researcher Intern (New York) — Summer 2027
--   Optiver — 2027 FutureFocus: Quants (Trading and Research)
--   Optiver — 2027 Internships — Trading, Research & Tech
--   IMC Trading — 2027 Internships (US)
--   Jump Trading — 2027 Students & New Grads
--   Akuna Capital — 2027 Internships
--   Susquehanna International Group (SIG) — 2027 Quantitative Trading Internships + Co-ops
--   Citadel Securities — 2027 Summer Internships
--   Hudson River Trading — 2027 Algorithm Development (Quant Research & Trading) Internship — Summer 2027
--   Tower Research Capital — 2027 Quantitative Trader/Researcher Intern — Summer 2027
--   DRW — 2027 Summer Internship
--   Virtu Financial — 2027 Internship Program
--   PEAK6 — 2027 Summer Internship  (page says only "Accepting applications beginning in July" (no day))
--   Optiver — 2027 FutureFocus: Tech
--   Optiver — 2027 QuantFocus: Performance Research
--   Five Rings — 2027 QT Connect — US
--   Tower Research Capital — 2027 Software Engineer Intern — Summer 2027
--   KKR — U.S. 2028 Summer Analyst Program  (program dates load by script; Wayback raw pages show no dates)
--   Blackstone — 2027 Summer Analyst Program
--   General Atlantic — 2027 Summer Growth Experience & Analyst Opportunities  (opened between 2025-01-19 ("stay tuned") and 2025-04-27 ("2026 Summer Analyst Program applications are now closed"); no open capture)
--   Bain & Company — 2027 Associate Consultant Internship
--   Bain & Company — 2027 Building Entrepreneurial Leaders (BEL)  (2025 page: "will open in early 2026"; no capture after 2026-01-16)
--   Boston Consulting Group — 2027 Internship Opportunities
--   Deloitte — 2027 Internships
--   Analysis Group — 2027 Summer Analyst Intern
--   EY — 2027 Internships — Students & Entry-Level
--   McKinsey & Company — 2027 Summer Business Analyst (Undergraduate)
--   Bain & Company — 2027 Summer Associate (MBA)
--   Accenture — 2027 Summer Analyst Program  (page only says "Applications will open late Fall 2025"; no exact date captured)
--   Accenture — 2027 Student Leadership Program  (page only says "Applications will open late Fall 2025"; no exact date captured)
--   Accenture — 2027 Elevate to Innovate Externship  (page only says "Applications will open late Fall 2025"; no exact date captured)
--   Booz Allen Hamilton — 2027 Summer Internships
