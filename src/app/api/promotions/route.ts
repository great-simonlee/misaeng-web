import { NextResponse } from 'next/server'

import { getRequestLocale } from '@lib/i18n/server'
import { isAppLocale, parseAppLocale } from '@lib/i18n/locales'
import { promotionCacheSeconds, runningPromotions } from '@lib/promotions/promotions'
import { getPromotions } from '@lib/promotions/promotions.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/promotions?locale=ko → { promotions: [{ id, endsAt (ms), places, icon, link, line, banner }] }
 * Public, read-only: the promotion notices running now, in one language (ko en vi zh-Hans zh-Hant ja th; English where
 * a text is missing). No member data and nothing about promotions that have not started. Web + apps 1.1.4+.
 */
export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams.get('locale')
  const explicit = isAppLocale(asked) ? asked : null
  try {
    const locale = explicit ?? parseAppLocale(request.headers.get('x-locale')) ?? (await getRequestLocale(request))
    const list = await getPromotions()
    const now = Date.now()
    return NextResponse.json(
      { promotions: runningPromotions(list, locale, now) },
      {
        headers: {
          // Without ?locale= the answer depends on headers: not shared
          'Cache-Control': explicit ? `public, max-age=0, s-maxage=${promotionCacheSeconds(list, now)}` : 'private, no-store',
        },
      },
    )
  } catch (error) {
    console.error('Promotions error:', error)
    // An error, not an empty list: the apps then keep their last good answer
    return NextResponse.json({ error: 'Promotions are unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
