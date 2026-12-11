import { NextResponse } from 'next/server'

import { BRAND_CONFIG } from '@lib/brand'
import { MISAENG_APP_STORE_URL, MISAENG_PLAY_STORE_URL } from '@widgets/nyc/MisaengStoreButtons'

export const dynamic = 'force-dynamic'

const IOS = /iPhone|iPad|iPod/i
const ANDROID = /Android/i
/**
 * Link-preview crawlers (KakaoTalk, Instagram / Facebook and iMessage = facebookexternalhit, Slack, X, Naver Yeti, …):
 * they get the page with the share card (og:image) instead of a store redirect. Crawler names only: in-app browsers
 * (Instagram, KAKAOTALK, NAVER, Line) carry the app's name for real people, who must still go to the store.
 */
const LINK_PREVIEW_BOT =
  /kakaotalk-scrap|facebookexternalhit|facebot|meta-externalagent|twitterbot|slackbot|discordbot|linkedinbot|whatsapp|telegrambot|yeti|daumoa|applebot|googlebot|bingbot|pinterest|skypeuripreview|embedly|redditbot|crawler|spider/i

const TITLE = '미생 — 미국 유학생 · 직장인의 생활 앱'
const DESCRIPTION = '하우징 · 채용 공고 · 비자 · 커뮤니티를 앱 하나로. Get the Misaeng app on the App Store and Google Play.'

/**
 * misaeng.com/app — the install link (QR codes, flyers, bios): iPhone/iPad → App Store, Android → Google Play,
 * anything else (a computer) → a small page with both store buttons. Misaeng only; other brands go home.
 */
export function GET(request: Request) {
  if (BRAND_CONFIG.id !== 'misaeng') return NextResponse.redirect(new URL('/', request.url), 307)
  const ua = request.headers.get('user-agent') || ''
  if (LINK_PREVIEW_BOT.test(ua)) return page()
  if (IOS.test(ua)) return NextResponse.redirect(MISAENG_APP_STORE_URL, 302)
  if (ANDROID.test(ua)) return NextResponse.redirect(MISAENG_PLAY_STORE_URL, 302)
  return page()
}

function page() {
  return new NextResponse(fallbackPage(), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  })
}

// Share card (public/img/og-app.png, 2400×1260 = 1200×630 @2x; owner picked design B 2026-12-08). Bump ?v= when it
// changes: KakaoTalk / Instagram cache previews by image URL.
const SITE = BRAND_CONFIG.productionUrl
const OG_IMAGE = '/img/og-app.png?v=1'

/** Computers, link-preview crawlers (and anything we can't tell): both stores + the share card. Korean first. */
function fallbackPage() {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>미생 앱 받기 · Get the Misaeng app</title>
<meta name="description" content="${DESCRIPTION}">
<meta name="apple-itunes-app" content="app-id=6826454902">
<link rel="canonical" href="${SITE}/app">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Misaeng">
<meta property="og:url" content="${SITE}/app">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${DESCRIPTION}">
<meta property="og:image" content="${SITE}${OG_IMAGE}">
<meta property="og:image:secure_url" content="${SITE}${OG_IMAGE}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="2400">
<meta property="og:image:height" content="1260">
<meta property="og:image:alt" content="미국 생활, 미생 하나로 — 하우징 · 채용 공고 · 비자 · 커뮤니티">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${TITLE}">
<meta name="twitter:description" content="${DESCRIPTION}">
<meta name="twitter:image" content="${SITE}${OG_IMAGE}">
<style>
  :root { color-scheme: light; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f5f6f8; color: #0f172a;
    font-family: Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Segoe UI', sans-serif; }
  main { width: min(360px, calc(100% - 32px)); background: #fff; border-radius: 24px; padding: 28px;
    box-shadow: 0 20px 50px rgba(15,23,42,.10); border: 1px solid rgba(15,23,42,.07); text-align: center; }
  img { width: 64px; height: 64px; border-radius: 16px; }
  h1 { font-size: 20px; margin: 16px 0 6px; letter-spacing: -0.02em; }
  p { margin: 0; color: #64748b; font-size: 14px; line-height: 1.5; }
  a { display: flex; align-items: center; justify-content: center; height: 48px; border-radius: 14px; margin-top: 10px;
    font-weight: 600; font-size: 15px; text-decoration: none; }
  .ios { background: #0f172a; color: #fff; margin-top: 22px; }
  .android { background: #fff; color: #0f172a; border: 1px solid rgba(15,23,42,.12); }
</style>
</head>
<body>
<main>
  <img src="/img/logo_square.png" alt="">
  <h1>미생 앱 받기</h1>
  <p>미국 유학생 · 직장인 커뮤니티 미생<br>Get the Misaeng app</p>
  <a class="ios" href="${MISAENG_APP_STORE_URL}">App Store</a>
  <a class="android" href="${MISAENG_PLAY_STORE_URL}">Google Play</a>
</main>
</body>
</html>`
}
