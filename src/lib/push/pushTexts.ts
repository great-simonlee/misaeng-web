/**
 * Push / inbox texts that are not in the message files: texts the ERP sends (digests), fixed templates (weekly postings,
 * plan notice) and the popular-post / question-pick headlines. Owner 2026-12-15: every notification goes out in the
 * member's app language, whatever their community — so all 7 app languages (ko · en · vi · zh-Hans · zh-Hant · ja · th).
 * Pure (no @lib imports) so pushTexts.test.mjs can run it.
 */

/** = APP_LOCALES in src/lib/i18n/locales.ts (pushTexts.test.mjs checks they match) */
export const PUSH_LOCALES = ['en', 'ko', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th'] as const
export type PushLocale = (typeof PUSH_LOCALES)[number]

/** One text per language; en (or ko, from an older ERP) is always there. */
export type LocalizedText = Partial<Record<PushLocale, string>>
type AllLocales = Record<PushLocale, string>

/** The member's language → en → ko (an ERP that still sends only ko / en, an older inbox row …). */
export function pickText(text: LocalizedText, locale: PushLocale): string {
  return text[locale] || text.en || text.ko || ''
}

/**
 * `{ ko, en, vi?, 'zh-Hans'?, … }` from a request body → cleaned texts (whitespace folded, cut at `max`). null when it
 * has neither ko nor en. An ERP from before 12-15 sends only ko + en: the rest then read English (pickText).
 */
export function parseLocalizedText(value: unknown, max: number): LocalizedText | null {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
  const out: LocalizedText = {}
  for (const locale of PUSH_LOCALES) {
    const text = clean(v[locale])
    if (text) out[locale] = text
  }
  if (!out.ko && !out.en) return null
  out.en ||= out.ko
  out.ko ||= out.en
  return out
}

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))

const render = (templates: AllLocales, values: Record<string, string | number> = {}): AllLocales =>
  Object.fromEntries(PUSH_LOCALES.map((locale) => [locale, fill(templates[locale], values)])) as AllLocales

// MARK: weekly postings digest (free members, Mondays — alertTiers.server.ts)

const WEEKLY = {
  title: {
    ko: '미생 · 이번 주 채용 공고',
    en: 'Misaeng · This week’s job postings',
    vi: 'Misaeng · Tin tuyển dụng tuần này',
    'zh-Hans': 'Misaeng · 本周招聘信息',
    'zh-Hant': 'Misaeng · 本週職缺',
    ja: 'Misaeng · 今週の求人',
    th: 'Misaeng · ประกาศงานประจำสัปดาห์',
  },
  one: {
    ko: '지난 한 주 {company} · {title} 공고가 올라왔어요',
    en: 'New posting this past week: {company} · {title}',
    vi: 'Tin tuyển dụng mới tuần qua: {company} · {title}',
    'zh-Hans': '过去一周的新职位：{company} · {title}',
    'zh-Hant': '過去一週的新職缺：{company} · {title}',
    ja: 'この1週間の新着求人：{company} · {title}',
    th: 'ประกาศงานใหม่ในสัปดาห์ที่ผ่านมา: {company} · {title}',
  },
  oneCompany: {
    ko: '지난 한 주 {company}에서 새 채용 공고 {n}개가 올라왔어요',
    en: '{n} new job postings from {company} this past week',
    vi: '{n} tin tuyển dụng mới từ {company} trong tuần qua',
    'zh-Hans': '过去一周 {company} 发布了 {n} 个新职位',
    'zh-Hant': '過去一週 {company} 新增了 {n} 個職缺',
    ja: 'この1週間で{company}の新着求人が{n}件ありました',
    th: 'สัปดาห์ที่ผ่านมา {company} มีประกาศงานใหม่ {n} ตำแหน่ง',
  },
  many: {
    ko: '지난 한 주 {c}개 회사에서 새 채용 공고 {n}개가 올라왔어요 · {top}{more}',
    en: '{n} new job postings from {c} companies this past week · {top}{more}',
    vi: '{n} tin tuyển dụng mới từ {c} công ty trong tuần qua · {top}{more}',
    'zh-Hans': '过去一周 {c} 家公司发布了 {n} 个新职位 · {top}{more}',
    'zh-Hant': '過去一週 {c} 家公司新增了 {n} 個職缺 · {top}{more}',
    ja: 'この1週間で{c}社から新着求人{n}件 · {top}{more}',
    th: 'สัปดาห์ที่ผ่านมามีประกาศงานใหม่ {n} ตำแหน่งจาก {c} บริษัท · {top}{more}',
  },
  more: {
    ko: ' 외',
    en: ' and more',
    vi: ' và nhiều hơn',
    'zh-Hans': ' 等',
    'zh-Hant': ' 等',
    ja: ' など',
    th: ' และอื่น ๆ',
  },
} satisfies Record<string, AllLocales>

/** "12 new job postings from 5 companies this past week · Google, Meta, Stripe and more" in every language. */
export function weeklyPostingsTexts(input: { count: number; companies: string[]; firstTitle: string }) {
  const { count: n, companies } = input
  const c = companies.length
  const top = companies.slice(0, 3).join(', ')
  const body: AllLocales =
    n === 1
      ? render(WEEKLY.one, { company: companies[0], title: input.firstTitle })
      : c === 1
        ? render(WEEKLY.oneCompany, { company: companies[0], n })
        : (Object.fromEntries(
            PUSH_LOCALES.map((l) => [l, fill(WEEKLY.many[l], { c, n, top, more: c > 3 ? WEEKLY.more[l] : '' })]),
          ) as AllLocales)
  return { title: { ...WEEKLY.title } as AllLocales, body }
}

/** One-time notice to free members when plan-based posting alerts switch on (alertTiers.server.ts). */
export const SWITCH_NOTICE_TEXT: { title: AllLocales; body: AllLocales } = {
  title: {
    ko: '새 채용 공고 알림이 바뀌었어요',
    en: 'Job posting alerts have changed',
    vi: 'Thông báo tin tuyển dụng mới đã thay đổi',
    'zh-Hans': '新职位提醒有变化',
    'zh-Hant': '新職缺通知有變更',
    ja: '新着求人の通知が変わりました',
    th: 'การแจ้งเตือนประกาศงานใหม่เปลี่ยนไปแล้ว',
  },
  body: {
    ko: '이제 무료 회원은 매주 월요일에 한 주 공고를 모아서 받아요. 매일 받으려면 미생 Premium을 시작해 보세요.',
    en: 'Free members now get one weekly digest on Mondays. Start Misaeng Premium to get new postings every weekday.',
    vi: 'Từ nay thành viên miễn phí nhận bản tổng hợp tin tuyển dụng mỗi thứ Hai. Dùng Misaeng Premium để nhận tin mới mỗi ngày trong tuần.',
    'zh-Hans': '免费会员现在每周一收到一次本周职位汇总。开通 Misaeng Premium，每个工作日都能收到新职位。',
    'zh-Hant': '免費會員現在每週一收到一次本週職缺彙整。開通 Misaeng Premium，每個平日都能收到新職缺。',
    ja: '無料会員は毎週月曜日に1週間分の求人まとめが届くようになりました。平日毎日受け取るにはMisaeng Premiumをお試しください。',
    th: 'ตอนนี้สมาชิกฟรีจะได้รับสรุปประกาศงานสัปดาห์ละครั้งทุกวันจันทร์ สมัคร Misaeng Premium เพื่อรับประกาศงานใหม่ทุกวันทำการ',
  },
}

// MARK: feed headlines (popular post, question of the day)

/**
 * The headlines the ERP suggests for a popular-post / question push (popularPosts.server.ts, questionPicks.server.ts).
 * The operator sends one text (in the space's language); when it is one of these unchanged, each member gets it in
 * their own language (localizeFeedTitle). A headline the operator wrote themselves goes out as written.
 */
export const FEED_TITLES = {
  poll: {
    ko: '📊 {n}명이 투표했어요',
    en: '📊 {n} people voted',
    vi: '📊 {n} người đã bình chọn',
    'zh-Hans': '📊 已有 {n} 人参与投票',
    'zh-Hant': '📊 已有 {n} 人參與投票',
    ja: '📊 {n}人が投票しました',
    th: '📊 มีคนโหวตแล้ว {n} คน',
  },
  resolved: {
    ko: '✅ 답이 채택된 질문이에요',
    en: '✅ This question got its answer',
    vi: '✅ Câu hỏi đã có câu trả lời',
    'zh-Hans': '✅ 这个问题已有采纳的回答',
    'zh-Hant': '✅ 這個問題已有採納的回答',
    ja: '✅ 回答が採用された質問です',
    th: '✅ คำถามนี้ได้คำตอบแล้ว',
  },
  comments: {
    ko: '💬 댓글 {n}개가 달린 글',
    en: '💬 {n} people are talking about this',
    vi: '💬 {n} bình luận đang bàn tán',
    'zh-Hans': '💬 {n} 条评论正在热议',
    'zh-Hant': '💬 {n} 則留言正在熱議',
    ja: '💬 {n}件のコメントで盛り上がっています',
    th: '💬 มี {n} ความคิดเห็นกำลังพูดถึงโพสต์นี้',
  },
  popular: {
    ko: '🔥 오늘의 인기 글',
    en: "🔥 Today's popular post",
    vi: '🔥 Bài viết nổi bật hôm nay',
    'zh-Hans': '🔥 今日热门帖子',
    'zh-Hant': '🔥 今日熱門貼文',
    ja: '🔥 今日の人気投稿',
    th: '🔥 โพสต์ยอดนิยมวันนี้',
  },
  questionPoll: {
    ko: '📊 오늘의 투표에 참여해 주세요',
    en: "📊 Today's poll",
    vi: '📊 Bình chọn hôm nay',
    'zh-Hans': '📊 今日投票，快来参与',
    'zh-Hant': '📊 今日投票，快來參與',
    ja: '📊 今日の投票に参加しよう',
    th: '📊 ร่วมโหวตประจำวันนี้',
  },
  question: {
    ko: '🙋 이 질문에 답해 줄 수 있나요?',
    en: '🙋 Can you answer this question?',
    vi: '🙋 Bạn có thể trả lời câu hỏi này không?',
    'zh-Hans': '🙋 你能回答这个问题吗？',
    'zh-Hant': '🙋 你能回答這個問題嗎？',
    ja: '🙋 この質問に答えられますか？',
    th: '🙋 ช่วยตอบคำถามนี้หน่อยได้ไหม?',
  },
} satisfies Record<string, AllLocales>

export type FeedTitleKind = keyof typeof FEED_TITLES

export function feedTitle(kind: FeedTitleKind, locale: PushLocale, n = 0): string {
  return fill(FEED_TITLES[kind][locale] ?? FEED_TITLES[kind].en, { n })
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A headline that is one of FEED_TITLES (any language, any count) → that headline in every language; otherwise null
 * (the operator's own text, sent as is).
 */
export function localizeFeedTitle(title: string): ((locale: PushLocale) => string) | null {
  const text = String(title || '').trim()
  for (const kind of Object.keys(FEED_TITLES) as FeedTitleKind[]) {
    for (const locale of PUSH_LOCALES) {
      const pattern = new RegExp(`^${escape(FEED_TITLES[kind][locale]).replace('\\{n\\}', '(\\d+)')}$`)
      const m = pattern.exec(text)
      if (m) {
        const n = m[1] ? Number(m[1]) : 0
        return (to) => feedTitle(kind, to, n)
      }
    }
  }
  return null
}
