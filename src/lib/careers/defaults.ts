import type { CareersData, CareersPage, JobPosition } from './careers'

/*
 * Built-in copy of misaeng.com/careers (as of 2026-12): shown when supabase/hiring_positions.sql has not run yet or
 * the read fails, so the page never breaks. The same texts are the SQL seed.
 */

export const FALLBACK_POSITIONS: JobPosition[] = [
  {
    id: null,
    slug: 'partnership-operations-intern',
    title: 'Partnership & Operations Intern',
    team: 'Partnerships & Operations',
    employmentType: 'intern',
    workMode: 'On-site · New York City',
    duration: null,
    compensation: null,
    applyBy: null,
    summary:
      'Support partnership outreach, operations, and day-to-day execution as we scale Misaeng in New York City. Ideal for someone detail-oriented and eager to learn startup operations.',
    sections: {
      roleOverview:
        'We are looking for a results-driven Partnership Intern to join our team in New York. This role is focused on the front-line expansion of our housing platform, Misaeng. You will be responsible for identifying potential housing providers and assisting students in discovering verified housing options. This is a hands-on role where your efforts in market outreach directly impact our growth in the New York City market.',
      keyResponsibilities: [
        'Identify potential housing partners, including independent landlords, property management companies, licensed real estate brokers, and co-living spaces across New York City.',
        'Visit potential properties to verify their condition and collect necessary visual/descriptive data for platform listing.',
        'Schedule and coordinate introductory meetings between senior management and potential partners.',
        'Represent Misaeng at campus events or student housing fairs to drive user community growth.',
        'Document outreach data and partnership leads in our internal CRM/tracking system.',
        'Prepare weekly reports on outreach success rates and partner feedback.',
        'Collaborate with the marketing team to align partnership pitches with current promotional campaigns.',
      ],
      requirements: [
        'Proactive Mindset: A self-starter who takes initiative in identifying new opportunities and managing outreach.',
        'Communication: Superior verbal and written communication skills; comfortable engaging with various stakeholders.',
        'Availability: Must be able to commit to 10–20 hours per week (Flexible schedule; approx. 15 hours/week preferred).',
      ],
      preferred: [],
      performanceCareerPath: [
        'Weekly Individual Performance Meetings to review outreach activity, property data collection, and successful partner onboarding.',
        'Career Growth: High-performing interns will be considered for Full-time Operations or Management positions after a 2-month evaluation period.',
        'Assessment will be based on the accuracy of property information collected and the efficiency of partnership outreach.',
      ],
    },
    interviewMinutes: 60,
    status: 'open',
  },
  {
    id: null,
    slug: 'marketing-content-strategy-intern',
    title: 'Marketing & Content Strategy Intern',
    team: 'Marketing',
    employmentType: 'intern',
    workMode: 'On-site · New York City',
    duration: null,
    compensation: null,
    applyBy: null,
    summary:
      'Build Misaeng’s brand presence and community engagement through viral-ready content, social channels, and New York City trend-driven marketing. Ideal for someone creative and trend-savvy.',
    sections: {
      roleOverview:
        'We are looking for a creative and trend-savvy Marketing Intern to join our team in New York. This role focuses on supporting Misaeng’s brand presence through AI-driven storytelling. Working closely with the Operations Manager, you will assist in creating content and managing social channels. This is a hands-on role where you will learn to use cutting-edge AI technology to fuel our user growth and platform credibility.',
      keyResponsibilities: [
        'AI-Powered Content Execution: Support the production of high-fidelity short-form videos (Reels/TikToks) by utilizing the Higgsfield Creator Plan under the guidance of the management team.',
        'Content Production: Script, film, and edit high-quality short-form videos (Reels/TikToks) focusing on New York City lifestyle, housing tips, and property showcases.',
        'Trend Analysis: Monitor and analyze the latest memes, social media trends, and New York City-specific viral topics to integrate them into our content calendar.',
        'Sales Support: Create visually compelling marketing materials (pitch decks, brochures) to assist the Partnership team in onboarding new housing providers.',
        'Community Engagement: Interact with student groups and international communities in New York City to foster trust and drive user acquisition.',
        'Brand Monitoring: Track engagement metrics and community feedback to optimize content performance and growth strategies.',
      ],
      requirements: [
        'Creative Flair: Proficiency in video editing tools (CapCut or Premiere) and design platforms (Canva or Adobe).',
        'Trend Sensitivity: A deep understanding of Gen Z/Millennial digital culture and a "social-first" mindset.',
        'Communication: Strong storytelling skills with the ability to create witty, relatable, and professional copy.',
        'Availability: Must be able to commit to 10–20 hours per week (Flexible schedule; approx. 15 hours/week preferred).',
      ],
      preferred: [],
      performanceCareerPath: [
        'Weekly Creative Sync: Individual meetings to review content performance (engagement, reach) and brainstorm upcoming trend-based campaigns.',
        'Career Growth: High-performing interns will be considered for Full-time Creative Lead or Marketing Management positions after a 2-month evaluation period.',
        'Assessment: Based on the quality/consistency of content produced and the growth of Misaeng’s digital community engagement.',
      ],
    },
    interviewMinutes: 60,
    status: 'open',
  },
]

export const FALLBACK_CAREERS_PAGE: CareersPage = {
  heroEyebrow: 'Careers',
  heroTitle: 'Join Misaeng',
  heroSubtitle:
    'We’re building Misaeng, the all-in-one app for international students and young professionals in the U.S.\nJoin a small New York team shipping it in 7 languages.',
  openingsTitle: 'Open positions',
  openingsBody:
    '**Partnership & Operations Intern**—support partnership outreach and day-to-day execution.\n**Marketing & Content Strategy Intern**—shape our brand, content, and growth channels. Both roles are New York City-based and ideal for those eager to learn startup operations.',
  applyTitle: 'How to apply',
  applyBody:
    'Please send your **resume** and **cover letter** to the email below. We’ll get back to qualified candidates as we review applications.',
  contactEmail: 'info@misaeng.com',
}

export const FALLBACK_CAREERS: CareersData = {
  page: FALLBACK_CAREERS_PAGE,
  positions: FALLBACK_POSITIONS,
  source: 'fallback',
}

/*
 * Ellieo guard: older ERP rows still describe the company as "Ellieo". Until they are fixed in ERP → Admin → Hiring,
 * /careers shows the built-in Misaeng copy for any page field (or a role's summary / sections, when the role has
 * built-in copy) that mentions it. Applied on the server so the old text never reaches the page.
 */
const mentionsEllieo = (value: unknown) =>
  /ellieo/i.test(typeof value === 'string' ? value : JSON.stringify(value ?? ''))

export function withoutEllieo(data: CareersData): CareersData {
  const page = { ...data.page }
  for (const key of Object.keys(page) as (keyof CareersPage)[]) {
    if (mentionsEllieo(page[key])) page[key] = FALLBACK_CAREERS_PAGE[key]
  }
  const positions = data.positions.map((position) => {
    const fallback = FALLBACK_POSITIONS.find((p) => p.slug === position.slug)
    if (!fallback) return position
    return {
      ...position,
      summary: mentionsEllieo(position.summary) ? fallback.summary : position.summary,
      sections: mentionsEllieo(position.sections) ? fallback.sections : position.sections,
    }
  })
  return { ...data, page, positions }
}
