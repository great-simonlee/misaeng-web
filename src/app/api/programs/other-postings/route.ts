import { NextResponse } from 'next/server'

import { getRequestLocale, getRequestT } from '@lib/i18n/server'
import { localizePosting } from '@lib/translations/postings'
import { toListPosting } from '@lib/company/postingList'
import { normalizeInternTerm } from '@lib/jobs/internTerm'
import { forCommunitySpace } from '@lib/jobs/postingSpace'
import { getRequestViewerSpace } from '@lib/community/space.server'
import { listPublicPostings } from '@lib/supabase/jobPostings.server'
import { listLinkedPostingIds } from '@lib/supabase/programs.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Newest first, at most this many */
const MAX_POSTINGS = 100

/**
 * GET /api/programs/other-postings?term=2027-summer → { postings } — the internship tab's "other intern postings"
 * under each term (owner 12-15): visible intern postings of that term (PublicPosting.internTerm) that aren't linked to
 * any program (programs.linked_posting_id; those show as the program itself). Open to everyone, like /api/programs.
 * Same items as /api/postings?view=list (localized, light list shape, the viewer's community space rule — a job in
 * Korea / Vietnam / … only in that country's space + Global). Newest first, 100 at most. 400 on a missing / bad term.
 */
export async function GET(request: Request) {
  const term = normalizeInternTerm(new URL(request.url).searchParams.get('term'))
  if (!term) {
    const t = await getRequestT(request, 'api')
    return NextResponse.json({ postings: [], error: t('programs.termInvalid') }, { status: 400 })
  }
  try {
    const [all, linked, locale, space] = await Promise.all([
      listPublicPostings(),
      listLinkedPostingIds(),
      getRequestLocale(request),
      getRequestViewerSpace(),
    ])
    const postings = forCommunitySpace(
      all.filter((p) => p.level === 'intern' && p.internTerm === term && !linked.has(p.id)),
      space,
    )
      .sort((a, b) => b.postedAt - a.postedAt)
      .slice(0, MAX_POSTINGS)
      .map((p) => toListPosting(localizePosting(p, locale)))
    return NextResponse.json({ postings }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Program other postings error:', error)
    const t = await getRequestT(request, 'api')
    return NextResponse.json({ postings: [], error: t('postings.loadFailed') }, { status: 500 })
  }
}
