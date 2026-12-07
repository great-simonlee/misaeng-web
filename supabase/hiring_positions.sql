-- Hiring: job positions + the Careers page text (misaeng.com/careers, misaeng.com/applicants, ERP → Admin → Hiring).
-- Run AFTER supabase/applicant_interviews.sql and supabase/applicant_interviews_confirm.sql, once on staging and once
-- on production (SQL Editor). Safe to re-run. Until it runs, misaeng.com/careers and /applicants show the built-in
-- copy of the two current internships (src/lib/careers/defaults.ts) and applicants are saved without a position.
--
-- Written only by misaeng-web / ellieo-erp with the service role key: RLS is on and there are no policies, so anon /
-- authenticated clients cannot read or write anything (the public pages read through misaeng-web's /api/careers).

create table if not exists public.job_positions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  title text not null check (char_length(title) between 1 and 120),
  team text not null default '' check (char_length(team) <= 80),
  employment_type text not null default 'intern' check (employment_type in ('intern', 'full_time', 'part_time', 'contract')),
  work_mode text not null default '' check (char_length(work_mode) <= 120),
  duration text check (duration is null or char_length(duration) <= 120),
  compensation text check (compensation is null or char_length(compensation) <= 120),
  apply_by date,
  summary text not null default '' check (char_length(summary) <= 600),
  -- { roleOverview: text, keyResponsibilities: [text], requirements: [text], preferred: [text], performanceCareerPath: [text] }
  -- (extensible: unknown keys are kept by the ERP editor)
  sections jsonb not null default '{}'::jsonb check (jsonb_typeof(sections) = 'object'),
  interview_minutes integer not null default 60 check (interview_minutes between 15 and 240),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  created_by text,
  updated_at timestamptz not null default now(),
  updated_by text
);

create index if not exists job_positions_status_sort_idx on public.job_positions (status, sort_order, created_at);

-- Careers page text (one row, id 'main')
create table if not exists public.careers_page (
  id text primary key default 'main' check (id = 'main'),
  hero_eyebrow text not null default '' check (char_length(hero_eyebrow) <= 80),
  hero_title text not null default '' check (char_length(hero_title) <= 160),
  hero_subtitle text not null default '' check (char_length(hero_subtitle) <= 1000),
  openings_title text not null default '' check (char_length(openings_title) <= 80),
  openings_body text not null default '' check (char_length(openings_body) <= 2000),
  apply_title text not null default '' check (char_length(apply_title) <= 80),
  apply_body text not null default '' check (char_length(apply_body) <= 2000),
  contact_email text not null default 'info@misaeng.com' check (char_length(contact_email) <= 254),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Which role an applicant applied for (old applicants stay null = "No position"; a deleted position → null)
alter table public.applicants add column if not exists position_id uuid references public.job_positions (id) on delete set null;
create index if not exists applicants_position_idx on public.applicants (position_id);

alter table public.job_positions enable row level security;
alter table public.careers_page enable row level security;
revoke all on public.job_positions from anon, authenticated;
revoke all on public.careers_page from anon, authenticated;
grant select, insert, update, delete on public.job_positions to service_role;
grant select, insert, update, delete on public.careers_page to service_role;

-- Seed: today's misaeng.com/careers (skipped when the rows exist, so ERP edits are never overwritten)
insert into public.job_positions (slug, title, team, employment_type, work_mode, duration, compensation, summary, sections, interview_minutes, status, sort_order, created_by)
values
(
  'partnership-operations-intern',
  'Partnership & Operations Intern',
  'Partnerships & Operations',
  'intern',
  'On-site · New York City',
  null,
  null,
  'Support partnership outreach, operations, and day-to-day execution as we scale Ellieo in New York City. Ideal for someone detail-oriented and eager to learn startup operations.',
  jsonb_build_object(
    'roleOverview', 'We are looking for a results-driven Partnership Intern to join our team in New York. This role is focused on the front-line expansion of our housing platform, Ellieo. You will be responsible for identifying potential housing providers and assisting students in discovering verified housing options. This is a hands-on role where your efforts in market outreach directly impact our growth in the New York City market.',
    'keyResponsibilities', jsonb_build_array(
      'Identify potential housing partners, including independent landlords, property management companies, licensed real estate brokers, and co-living spaces across New York City.',
      'Visit potential properties to verify their condition and collect necessary visual/descriptive data for platform listing.',
      'Schedule and coordinate introductory meetings between senior management and potential partners.',
      'Represent Misaeng/Ellieo at campus events or student housing fairs to drive user community growth.',
      'Document outreach data and partnership leads in our internal CRM/tracking system.',
      'Prepare weekly reports on outreach success rates and partner feedback.',
      'Collaborate with the marketing team to align partnership pitches with current promotional campaigns.'
    ),
    'requirements', jsonb_build_array(
      'Proactive Mindset: A self-starter who takes initiative in identifying new opportunities and managing outreach.',
      'Communication: Superior verbal and written communication skills; comfortable engaging with various stakeholders.',
      'Availability: Must be able to commit to 10–20 hours per week (Flexible schedule; approx. 15 hours/week preferred).'
    ),
    'preferred', jsonb_build_array(),
    'performanceCareerPath', jsonb_build_array(
      'Weekly Individual Performance Meetings to review outreach activity, property data collection, and successful partner onboarding.',
      'Career Growth: High-performing interns will be considered for Full-time Operations or Management positions after a 2-month evaluation period.',
      'Assessment will be based on the accuracy of property information collected and the efficiency of partnership outreach.'
    )
  ),
  60,
  'open',
  10,
  'seed'
),
(
  'marketing-content-strategy-intern',
  'Marketing & Content Strategy Intern',
  'Marketing',
  'intern',
  'On-site · New York City',
  null,
  null,
  'Build Ellieo’s brand presence and community engagement through viral-ready content, social channels, and New York City trend-driven marketing. Ideal for someone creative and trend-savvy.',
  jsonb_build_object(
    'roleOverview', 'We are looking for a creative and trend-savvy Marketing Intern to join our team in New York. This role focuses on supporting Ellieo’s brand presence through AI-driven storytelling. Working closely with the Operations Manager, you will assist in creating content and managing social channels. This is a hands-on role where you will learn to use cutting-edge AI technology to fuel our user growth and platform credibility.',
    'keyResponsibilities', jsonb_build_array(
      'AI-Powered Content Execution: Support the production of high-fidelity short-form videos (Reels/TikToks) by utilizing the Higgsfield Creator Plan under the guidance of the management team.',
      'Content Production: Script, film, and edit high-quality short-form videos (Reels/TikToks) focusing on New York City lifestyle, housing tips, and property showcases.',
      'Trend Analysis: Monitor and analyze the latest memes, social media trends, and New York City-specific viral topics to integrate them into our content calendar.',
      'Sales Support: Create visually compelling marketing materials (pitch decks, brochures) to assist the Partnership team in onboarding new housing providers.',
      'Community Engagement: Interact with student groups and international communities in New York City to foster trust and drive user acquisition.',
      'Brand Monitoring: Track engagement metrics and community feedback to optimize content performance and growth strategies.'
    ),
    'requirements', jsonb_build_array(
      'Creative Flair: Proficiency in video editing tools (CapCut or Premiere) and design platforms (Canva or Adobe).',
      'Trend Sensitivity: A deep understanding of Gen Z/Millennial digital culture and a "social-first" mindset.',
      'Communication: Strong storytelling skills with the ability to create witty, relatable, and professional copy.',
      'Availability: Must be able to commit to 10–20 hours per week (Flexible schedule; approx. 15 hours/week preferred).'
    ),
    'preferred', jsonb_build_array(),
    'performanceCareerPath', jsonb_build_array(
      'Weekly Creative Sync: Individual meetings to review content performance (engagement, reach) and brainstorm upcoming trend-based campaigns.',
      'Career Growth: High-performing interns will be considered for Full-time Creative Lead or Marketing Management positions after a 2-month evaluation period.',
      'Assessment: Based on the quality/consistency of content produced and the growth of Ellieo’s digital community engagement.'
    )
  ),
  60,
  'open',
  20,
  'seed'
)
on conflict (slug) do nothing;

insert into public.careers_page (id, hero_eyebrow, hero_title, hero_subtitle, openings_title, openings_body, apply_title, apply_body, contact_email, updated_by)
values (
  'main',
  'Careers',
  'Join Misaeng',
  E'We are building Ellieo—next-gen housing for New York City.\nWe’re looking for driven interns to help us grow from the ground up.',
  'Open positions',
  E'**Partnership & Operations Intern**—support partnership outreach and day-to-day execution.\n**Marketing & Content Strategy Intern**—shape our brand, content, and growth channels. Both roles are New York City-based and ideal for those eager to learn startup operations.',
  'How to apply',
  'Please send your **resume** and **cover letter** to the email below. We’ll get back to qualified candidates as we review applications.',
  'info@misaeng.com',
  'seed'
)
on conflict (id) do nothing;
