-- Program tracker: register the seed firms that have no Misaeng company yet, and link their programs (owner 12-14).
-- After programs_seed_2027.sql. Safe to re-run. Prod on 12-14 had 40 programs with company_id null: their firms were
-- not in public.companies, so programs_seed_2027.sql left them unlinked.
--   1. adds each seed firm (62) that has no live company with the same slug, name or alias — industry finance /
--      consulting from the program category, careers_url + students_url = the firm's program page from the seed,
--      country US (the programs are at US offices), internal_notes says where it came from;
--   2. links every program with no company to the company of its firm (seed slug first, then name / alias);
--   3. lists what it added and how many programs are still unlinked (expect 0).
-- New companies show in the apps' company list right away (with 0 postings until a collector or staff adds some).

drop table if exists pg_temp.seed_firms;
create temporary table seed_firms (slug text, name text, industry text, page_url text);
insert into seed_firms (slug, name, industry, page_url) values
  ('jpmorgan-chase', 'J.P. Morgan', 'finance', 'https://www.jpmorganchase.com/careers/explore-opportunities/programs/investment-banking-summer-analyst'),
  ('bank-of-america', 'Bank of America', 'finance', 'https://careers.bankofamerica.com/en-us/students/programs/global-corporate-investment-banking'),
  ('citi', 'Citi', 'finance', 'https://jobs.citi.com/early-career-programs-internships'),
  ('deutsche-bank', 'Deutsche Bank', 'finance', 'https://careers.db.com/students-graduates/internship-programme/'),
  ('ubs', 'UBS', 'finance', 'https://www.ubs.com/global/en/careers/early-careers/summer-internship-program.html'),
  ('jefferies', 'Jefferies', 'finance', 'https://www.jefferies.com/careers/students-and-graduates/'),
  ('evercore', 'Evercore', 'finance', 'https://www.evercore.com/careers/students-graduates/students-graduates-u-s/'),
  ('centerview-partners', 'Centerview Partners', 'finance', 'https://www.centerviewpartners.com/careers'),
  ('pjt-partners', 'PJT Partners', 'finance', 'https://www.pjtpartners.com/careers/students'),
  ('moelis', 'Moelis & Company', 'finance', 'https://www.moelis.com/careers/explore-opportunities/?tab=students-and-graduates'),
  ('barclays', 'Barclays', 'finance', 'https://search.jobs.barclays/internships-investment-banking'),
  ('rbc-capital-markets', 'RBC Capital Markets', 'finance', 'https://www.rbccm.com/en/careers/programs'),
  ('mufg', 'MUFG', 'finance', 'https://careers.mufgamericas.com/careers/corporate-investment-banking-and-global-markets-summer-analyst-program'),
  ('mizuho', 'Mizuho', 'finance', 'https://www.mizuhogroup.com/americas/careers/campus-recruiting'),
  ('william-blair', 'William Blair', 'finance', 'https://www.williamblair.com/Careers/Campus-Recruiting/Investment-Banking'),
  ('piper-sandler', 'Piper Sandler', 'finance', 'https://www.pipersandler.com/careers/students'),
  ('morgan-stanley', 'Morgan Stanley', 'finance', 'https://www.morganstanley.com/people-opportunities/students-graduates'),
  ('wells-fargo', 'Wells Fargo', 'finance', 'https://www.wellsfargojobs.com/en/jobs/r-568617/2027-investment-banking-summer-associate-program-early-careers/'),
  ('lazard', 'Lazard', 'finance', 'https://icbpjb.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/LazardStudentCareers/jobs'),
  ('stifel', 'Stifel', 'finance', 'https://stifelinstitutional.com/careers/campus-entry-level/'),
  ('blackrock', 'BlackRock', 'finance', 'https://careers.blackrock.com/students-and-graduates-americas'),
  ('wellington-management', 'Wellington Management', 'finance', 'https://www.wellington.com/en/about-us/campus-programs'),
  ('t-rowe-price', 'T. Rowe Price', 'finance', 'https://www.troweprice.com/en/us/careers/career-pathways/internships'),
  ('vanguard', 'Vanguard', 'finance', 'https://www.vanguardjobs.com/students/'),
  ('alliancebernstein', 'AllianceBernstein', 'finance', 'https://www.alliancebernstein.com/corporate/en/careers/students.html'),
  ('arrowstreet-capital', 'Arrowstreet Capital', 'finance', 'https://www.arrowstreetcapital.com/student-careers/'),
  ('fidelity-investments', 'Fidelity Investments', 'finance', 'https://jobs.fidelity.com/en/students/internships/'),
  ('bridgewater', 'Bridgewater Associates', 'finance', 'https://www.bridgewater.com/working-at-bridgewater/students'),
  ('point72', 'Point72', 'finance', 'https://point72.com/students-early-career/'),
  ('millennium', 'Millennium Management', 'finance', 'https://www.mlp.com/careers/students/'),
  ('balyasny', 'Balyasny Asset Management', 'finance', 'https://www.bamfunds.com/careers/internships'),
  ('aqr', 'AQR Capital Management', 'finance', 'https://www.aqr.com/Our-Firm/Greenwich-Internships'),
  ('citadel', 'Citadel', 'finance', 'https://www.citadel.com/careers/internships/'),
  ('squarepoint', 'Squarepoint Capital', 'finance', 'https://www.squarepoint-capital.com/early-careers'),
  ('schonfeld', 'Schonfeld', 'finance', 'https://www.schonfeld.com/careers/students-and-early-career/'),
  ('jane-street', 'Jane Street', 'finance', 'https://www.janestreet.com/join-jane-street/internships/'),
  ('two-sigma', 'Two Sigma', 'finance', 'https://www.twosigma.com/careers/internships/'),
  ('de-shaw', 'D. E. Shaw', 'finance', 'https://www.deshaw.com/careers/quantitative-researcher-intern-new-york-summer-2027-5890'),
  ('optiver', 'Optiver', 'finance', 'https://www.optiver.com/join-us/jobs/trading/chicago/futurefocus-quants-trading-and-research-2027/'),
  ('imc', 'IMC Trading', 'finance', 'https://www.imc.com/us/careers/students-graduates/internships'),
  ('jump-trading', 'Jump Trading', 'finance', 'https://www.jumptrading.com/hr/students-new-grads'),
  ('akuna-capital', 'Akuna Capital', 'finance', 'https://akunacapital.com/work-with-us/internships/'),
  ('five-rings', 'Five Rings', 'finance', 'https://fiverings.com/careers/'),
  ('susquehanna', 'Susquehanna International Group (SIG)', 'finance', 'https://careers.sig.com/quantitative-trading-internships-co-ops/jobs'),
  ('citadel-securities', 'Citadel Securities', 'finance', 'https://www.citadelsecurities.com/careers/internships/'),
  ('hudson-river-trading', 'Hudson River Trading', 'finance', 'https://www.hudsonrivertrading.com/hrt-job/algorithm-development-quant-research-trading-internship-summer-2027/'),
  ('tower-research-capital', 'Tower Research Capital', 'finance', 'https://tower-research.com/internships/'),
  ('drw', 'DRW', 'finance', 'https://www.drw.com/work-at-drw/interns'),
  ('virtu-financial', 'Virtu Financial', 'finance', 'https://www.virtu.com/careers/'),
  ('peak6', 'PEAK6', 'finance', 'https://peak6.com/campus/'),
  ('kkr', 'KKR', 'finance', 'https://www.kkr.com/careers/student-careers'),
  ('blackstone', 'Blackstone', 'finance', 'https://www.blackstone.com/careers/students/'),
  ('general-atlantic', 'General Atlantic', 'finance', 'https://www.generalatlantic.com/early-careers/'),
  ('bain-and-company', 'Bain & Company', 'consulting', 'https://www.bain.com/careers/work-with-us/internships-programs/associate-consultant-internship/'),
  ('bcg', 'Boston Consulting Group', 'consulting', 'https://careers.bcg.com/global/en/internship-opportunities'),
  ('deloitte', 'Deloitte', 'consulting', 'https://www.deloitte.com/us/en/careers/internships.html'),
  ('analysis-group', 'Analysis Group', 'consulting', 'https://www.analysisgroup.com/careers/career-path/summer-analyst-intern/'),
  ('ey', 'EY', 'consulting', 'https://www.ey.com/en_us/careers/students-and-entry-level-professionals'),
  ('mckinsey', 'McKinsey & Company', 'consulting', 'https://www.mckinsey.com/careers/students/undergraduate-degree'),
  ('accenture', 'Accenture', 'consulting', 'https://www.accenture.com/us-en/careers/life-at-accenture/internships-students'),
  ('booz-allen-hamilton', 'Booz Allen Hamilton', 'consulting', 'https://www.boozallen.com/careers/internships-and-early-careers.html'),
  ('cornerstone-research', 'Cornerstone Research', 'consulting', 'https://www.cornerstone.com/careers/analyst/');

-- Prod 12-14 preview: J.P. Morgan is the existing company jpmorgan-chase (JPMorgan Chase) — its seed row uses that slug,
-- so nothing new is created for it; the name is added as an alias so name matching finds it too.
update public.companies
set aliases = array_append(aliases, 'J.P. Morgan'), updated_at = now()
where slug = 'jpmorgan-chase' and deleted_at is null and not ('J.P. Morgan' = any(aliases));

insert into public.companies (slug, name, industry, careers_url, students_url, country, internal_notes)
select f.slug, f.name, f.industry, f.page_url, f.page_url, 'US',
       'Added 2026-12-14 so program tracker programs link to a company (programs_link_companies.sql). Check logo / careers page.'
from seed_firms f
where not exists (
  select 1 from public.companies c
  where c.deleted_at is null
    and (c.slug = f.slug or lower(c.name) = lower(f.name)
         or exists (select 1 from unnest(c.aliases) a where lower(a) = lower(f.name)))
);

update public.programs p
set company_id = c.id, updated_at = now()
from seed_firms f
join public.companies c on c.deleted_at is null and c.slug = f.slug
where p.company_id is null and p.deleted_at is null and lower(p.company_name) = lower(f.name);

update public.programs p
set company_id = c.id, updated_at = now()
from public.companies c
where p.company_id is null and p.deleted_at is null and c.deleted_at is null
  and (lower(c.name) = lower(p.company_name)
       or exists (select 1 from unnest(c.aliases) a where lower(a) = lower(p.company_name)));

notify pgrst, 'reload schema';

select 'added: ' || string_agg(c.name, ', ' order by c.name) as result
from public.companies c
where c.deleted_at is null and c.internal_notes like 'Added 2026-12-14 so program tracker%'
union all
select 'programs still without a company: ' || count(*) from public.programs where deleted_at is null and company_id is null;

