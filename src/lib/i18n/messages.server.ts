import { isAppOnlyLocale, type AppLocale, type AppOnlyLocale, type Locale } from './locales'
import { mergeMessages, type MessageTree } from './translate'

/**
 * 화면 문구 파일: `src/messages/{locale}/{namespace}.json`
 * 새 화면 묶음을 추가하면 NAMESPACES에도 추가한다. 한국어(ko)가 원문이고 en이 기준 번역이다.
 */
export const NAMESPACES = [
  'common',
  'nav',
  'hub',
  'auth',
  'me',
  'community',
  'food',
  'housing',
  'reviews',
  'companies',
  'credit',
  'points',
  'partners',
  'legal',
  'consent',
  'api',
  'premium',
  'applicants',
] as const

export type Namespace = (typeof NAMESPACES)[number]

async function loadNamespace(locale: Locale, namespace: Namespace): Promise<MessageTree> {
  try {
    const mod = (await import(`../../messages/${locale}/${namespace}.json`)) as {
      default: MessageTree
    }
    return mod.default ?? {}
  } catch {
    return {}
  }
}

async function loadLocale(locale: Locale): Promise<MessageTree> {
  const entries = await Promise.all(
    NAMESPACES.map(async (ns) => [ns, await loadNamespace(locale, ns)] as const),
  )
  return Object.fromEntries(entries)
}

/**
 * 앱 전용 언어(zh-Hans · zh-Hant · ja · th)의 서버 문구 — 푸시·알림함만 (owner 2026-12-15: 모든 알림은 회원의 앱 언어로).
 * `src/messages/app-only/{locale}.json` 한 파일에 네임스페이스 트리 그대로 (`api.push`, `api.support.push`,
 * `api.points.push`, `credit.ledger.reasons`, `points.reasons` …). 이 파일이 서버 쪽 원본이다: 처음엔 misaeng-app
 * shared/messages/{locale}/web.json의 같은 키를 옮겨 왔고, 새 푸시 문구는 ko/en/vi와 함께 여기에 쓴다
 * (pushMessages.test.mjs가 7개 언어 모두 있는지 본다). 웹 화면에는 이 언어가 없다.
 * 예외: API가 앱 언어로 바꿔 주는 데이터 라벨 `companies.industries` (회사 업계, owner 2026-12-15).
 */
async function loadAppOnly(locale: AppOnlyLocale): Promise<MessageTree> {
  try {
    const mod = (await import(`../../messages/app-only/${locale}.json`)) as { default: MessageTree }
    return mod.default ?? {}
  } catch {
    return {}
  }
}

const cache = new Map<AppLocale, Promise<MessageTree>>()

/**
 * 빠진 문구는 en → ko 순으로 채운다. 번역이 늦어도 화면에 키가 그대로 보이지 않게 한다.
 * (ko 화면은 ko → en 순). 앱 전용 언어는 ko → en 위에 app-only 파일 (푸시 문구 밖은 영어).
 */
export function getMessages(locale: AppLocale): Promise<MessageTree> {
  const cached = cache.get(locale)
  if (cached) return cached
  let promise: Promise<MessageTree>
  if (isAppOnlyLocale(locale)) {
    promise = Promise.all([loadLocale('ko'), loadLocale('en'), loadAppOnly(locale)]).then((trees) => mergeMessages(...trees))
  } else {
    const chain: Locale[] = locale === 'ko' ? ['en', 'ko'] : ['ko', 'en', locale]
    const unique = [...new Set(chain)]
    promise = Promise.all(unique.map(loadLocale)).then((trees) => mergeMessages(...trees))
  }
  if (process.env.NODE_ENV === 'production') cache.set(locale, promise)
  return promise
}

/** 서버에서만 쓰는 문구(API 에러 등) */
const SERVER_ONLY_NAMESPACES: readonly string[] = ['api']

/** 브라우저로 보낼 문구 (서버 전용 네임스페이스 제외) */
export async function getClientMessages(locale: Locale): Promise<MessageTree> {
  const messages = await getMessages(locale)
  return Object.fromEntries(
    Object.entries(messages).filter(([ns]) => !SERVER_ONLY_NAMESPACES.includes(ns)),
  )
}
