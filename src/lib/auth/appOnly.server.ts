import { NextResponse } from 'next/server'

import { getRequestBearerToken } from '@/app/api/agent-auth/lib/ellieoServer'
import { BRAND_CONFIG } from '@lib/brand'
import type { Translate } from '@lib/i18n/translate'

export const APP_ONLY_CODE = 'APP_ONLY'

/**
 * 채팅은 미생 앱에서만 (owner 12-14): misaeng.com 웹에서는 회원끼리(중고거래 문의)나 하우징 담당자와 대화를 시작하거나
 * 메시지를 보낼 수 없다. 앱(iOS·Android)은 항상 `Authorization: Bearer` 로, 웹은 쿠키 세션으로 부르므로 Bearer 가 없으면
 * 웹 요청이다 (/api/translate 와 같은 규칙). 읽기(GET)는 막지 않는다. Ellieo 배포는 그대로.
 * t는 `getRequestT(request, 'api')`. 막을 때 403 `{ error, code: 'APP_ONLY' }`, 아니면 null.
 */
export async function webChatRefusal(t: Translate) {
  if (BRAND_CONFIG.id !== 'misaeng') return null
  if (await getRequestBearerToken()) return null
  return NextResponse.json({ error: t('translate.appOnly'), code: APP_ONLY_CODE }, { status: 403 })
}
