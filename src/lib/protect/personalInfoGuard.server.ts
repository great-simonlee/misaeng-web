import { NextResponse } from 'next/server'

import { isGatedReviewBoard } from '@lib/community/reviewAccess'
import type { Translate } from '@lib/i18n/translate'

import {
  findPersonalInfo,
  PERSONAL_INFO_CODE,
  personalInfoKinds,
  type PersonalInfoScope,
} from './personalInfo'

/**
 * Personal-info guard for the write routes (owner 2026-12-15). Rules: personalInfo.ts.
 * → null (fine) or 400 { error, code: 'PERSONAL_INFO', kinds, samples } (samples are masked).
 * `t` = the route's 'api' namespace translator.
 */

/** Which rules a board's posts get; null = not checked (roommate / housing keep their own contact rules). */
export function personalInfoScopeForBoard(board: string | null | undefined): PersonalInfoScope | null {
  if (!board) return null
  if (board === 'job-review' || isGatedReviewBoard(board)) return 'review'
  if (board === 'food') return 'food'
  if (board === 'marketplace') return 'market'
  if (board === 'feed' || board === 'anonymous') return 'qna'
  return null
}

export function personalInfoResponse(
  t: Translate,
  scope: PersonalInfoScope | null,
  ...values: unknown[]
): NextResponse | null {
  if (!scope) return null
  const hits = findPersonalInfo(scope, ...values)
  if (hits.length === 0) return null
  const kinds = personalInfoKinds(hits)
  return NextResponse.json(
    {
      error: t('community.personalInfo.blocked', {
        kinds: kinds.map((kind) => t(`community.personalInfo.kinds.${kind}`)).join(', '),
      }),
      code: PERSONAL_INFO_CODE,
      kinds,
      samples: hits.map((hit) => hit.sample),
    },
    { status: 400 },
  )
}
