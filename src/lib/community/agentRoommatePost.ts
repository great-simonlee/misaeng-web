/**
 * Agent roommate posts (owner 2026-12-24): when an ERP client is "Waiting for Roommate" and agreed to be shown on
 * Misaeng ("Show on Misaeng"), the ERP posts them on the 룸메이트 · 서블렛 board through /api/internal/roommate-posts.
 *
 * Owner rule: an ORDINARY roommate post in the existing structure — the apps and the website render it with no code
 * change. Only existing fields are filled: title, contentHtml, location, detail / roommateLookingFor 'together',
 * budget, move-in, MBTI, listing photos, and the existing `translations` (all 7 app languages, built here from
 * templates + the ERP's intro translations). Author = the Responsible Agent's Misaeng account when one matches the
 * agent's email (agentAccount.server.ts), else no account and the agent's name as the nickname.
 * Inquiries = what any roommate post does (comments to the author). Expiry / extend / edit / delete live in the ERP,
 * which closes (status 'closed') or deletes the post. The roommate board is shared by every community space already.
 * Never in it: the client's name, contact, photo or ERP id.
 *
 * Pure (no server imports) so `agentRoommatePost.test.mjs` can run it under plain `node --test`.
 */

export const AGENT_POST_LOCALES = ['en', 'ko', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th'] as const
export type AgentPostLocale = (typeof AGENT_POST_LOCALES)[number]

export type AgentRoommateListing = {
  id: string
  title: string
  area: string
  unitNumber: string | null
  roomType: string | null
  image: string | null
}

export type AgentRoommateProfileInput = {
  type: 'student' | 'professional' | null
  school: string | null
  field: string | null
  gender: 'female' | 'male' | null
  country: string | null
  mbti: string | null
  intro: string
  introTranslations: Partial<Record<string, string>>
}

export type AgentRoommatePostTexts = Record<AgentPostLocale, { title: string; contentHtml: string }>

const TEXT: Record<
  AgentPostLocale,
  {
    title: string
    student: string
    professional: string
    female: string
    male: string
    from: (country: string) => string
    waitingAt: string
    wants: (room: string) => string
    agent: (name: string) => string
    agentNoName: string
    ask: string
    more: (n: number) => string
    fields: Record<string, string>
    rooms: Record<string, string>
  }
> = {
  en: {
    title: 'Looking for a roommate',
    student: 'Student',
    professional: 'Professional',
    female: 'Female',
    male: 'Male',
    from: (c) => `From ${c}`,
    waitingAt: 'Waiting for a roommate at',
    wants: (r) => `wants ${r}`,
    agent: (n) => `Posted by licensed real estate agent ${n} for a Misaeng client.`,
    agentNoName: 'Posted by a licensed real estate agent for a Misaeng client.',
    ask: 'Interested in living together? Leave a comment below — the agent will answer. The client’s name and contact are never shared.',
    more: (n) => `+${n} more`,
    fields: {
      tech: 'Tech', finance: 'Finance', consulting: 'Consulting', healthcare: 'Healthcare', design: 'Design',
      marketing: 'Marketing', engineering: 'Engineering', education: 'Education', other: 'Other field',
    },
    rooms: {
      entire: 'the entire unit', 'master-w-bath': 'a master bedroom with bath', 'master-wo-bath': 'a master bedroom (shared bath)',
      'regular-bedroom': 'a regular bedroom', flexroom: 'a flex room', other: 'a room',
    },
  },
  ko: {
    title: '함께 살 룸메이트 찾아요',
    student: '학생',
    professional: '직장인',
    female: '여성',
    male: '남성',
    from: (c) => `${c} 출신`,
    waitingAt: '룸메이트를 기다리는 매물',
    wants: (r) => `희망 룸 · ${r}`,
    agent: (n) => `면허 있는 부동산 에이전트 ${n} 님이 Misaeng 고객을 대신해 올린 글이에요.`,
    agentNoName: '면허 있는 부동산 에이전트가 Misaeng 고객을 대신해 올린 글이에요.',
    ask: '함께 살고 싶다면 아래에 댓글을 남겨 주세요. 담당 에이전트가 답해 드려요 — 고객의 이름과 연락처는 공개되지 않아요.',
    more: (n) => `외 ${n}곳`,
    fields: {
      tech: '테크', finance: '금융', consulting: '컨설팅', healthcare: '헬스케어', design: '디자인',
      marketing: '마케팅', engineering: '엔지니어링', education: '교육', other: '기타 분야',
    },
    rooms: {
      entire: '유닛 전체', 'master-w-bath': '마스터룸 (욕실 포함)', 'master-wo-bath': '마스터룸 (공용 욕실)',
      'regular-bedroom': '일반 방', flexroom: '플렉스 룸', other: '기타 방',
    },
  },
  vi: {
    title: 'Tìm bạn ở ghép',
    student: 'Sinh viên',
    professional: 'Người đi làm',
    female: 'Nữ',
    male: 'Nam',
    from: (c) => `Đến từ ${c}`,
    waitingAt: 'Đang chờ bạn ở ghép tại',
    wants: (r) => `muốn ở ${r}`,
    agent: (n) => `Bài đăng của môi giới bất động sản có giấy phép ${n} thay cho một khách hàng của Misaeng.`,
    agentNoName: 'Bài đăng của một môi giới bất động sản có giấy phép thay cho một khách hàng của Misaeng.',
    ask: 'Muốn ở cùng? Hãy để lại bình luận bên dưới — môi giới sẽ trả lời. Tên và liên lạc của khách hàng không bao giờ được chia sẻ.',
    more: (n) => `và ${n} căn khác`,
    fields: {
      tech: 'Công nghệ', finance: 'Tài chính', consulting: 'Tư vấn', healthcare: 'Y tế', design: 'Thiết kế',
      marketing: 'Marketing', engineering: 'Kỹ thuật', education: 'Giáo dục', other: 'Ngành khác',
    },
    rooms: {
      entire: 'nguyên căn', 'master-w-bath': 'phòng master có phòng tắm riêng', 'master-wo-bath': 'phòng master (tắm chung)',
      'regular-bedroom': 'phòng thường', flexroom: 'phòng flex', other: 'một phòng',
    },
  },
  'zh-Hans': {
    title: '寻找室友',
    student: '学生',
    professional: '上班族',
    female: '女性',
    male: '男性',
    from: (c) => `来自${c}`,
    waitingAt: '正在等室友的房源',
    wants: (r) => `想住${r}`,
    agent: (n) => `由持牌房地产经纪人 ${n} 代 Misaeng 客户发布。`,
    agentNoName: '由持牌房地产经纪人代 Misaeng 客户发布。',
    ask: '想一起住的话，请在下方留言，经纪人会回复您——客户的姓名和联系方式不会公开。',
    more: (n) => `等 ${n} 处`,
    fields: {
      tech: '科技', finance: '金融', consulting: '咨询', healthcare: '医疗健康', design: '设计',
      marketing: '市场营销', engineering: '工程', education: '教育', other: '其他行业',
    },
    rooms: {
      entire: '整套', 'master-w-bath': '带独立卫浴的主卧', 'master-wo-bath': '主卧（共用卫浴）',
      'regular-bedroom': '普通卧室', flexroom: '隔间房', other: '其他房间',
    },
  },
  'zh-Hant': {
    title: '徵求室友',
    student: '學生',
    professional: '上班族',
    female: '女性',
    male: '男性',
    from: (c) => `來自${c}`,
    waitingAt: '正在等室友的房源',
    wants: (r) => `想住${r}`,
    agent: (n) => `由持牌房地產經紀人 ${n} 代 Misaeng 客戶刊登。`,
    agentNoName: '由持牌房地產經紀人代 Misaeng 客戶刊登。',
    ask: '想一起住的話，請在下方留言，經紀人會回覆您——客戶的姓名和聯絡方式不會公開。',
    more: (n) => `等 ${n} 處`,
    fields: {
      tech: '科技', finance: '金融', consulting: '顧問', healthcare: '醫療保健', design: '設計',
      marketing: '行銷', engineering: '工程', education: '教育', other: '其他產業',
    },
    rooms: {
      entire: '整層', 'master-w-bath': '附獨立衛浴的主臥', 'master-wo-bath': '主臥（共用衛浴）',
      'regular-bedroom': '一般臥室', flexroom: '隔間房', other: '其他房間',
    },
  },
  ja: {
    title: 'ルームメイト募集中',
    student: '学生',
    professional: '社会人',
    female: '女性',
    male: '男性',
    from: (c) => `${c}出身`,
    waitingAt: 'ルームメイトを待っている物件',
    wants: (r) => `希望：${r}`,
    agent: (n) => `認可を受けた不動産エージェント ${n} が Misaeng のお客様に代わって投稿しています。`,
    agentNoName: '認可を受けた不動産エージェントが Misaeng のお客様に代わって投稿しています。',
    ask: '一緒に住みたい方は、下にコメントを残してください。エージェントがお答えします。お客様の名前や連絡先が公開されることはありません。',
    more: (n) => `ほか${n}件`,
    fields: {
      tech: 'テック', finance: '金融', consulting: 'コンサルティング', healthcare: 'ヘルスケア', design: 'デザイン',
      marketing: 'マーケティング', engineering: 'エンジニアリング', education: '教育', other: 'その他の業界',
    },
    rooms: {
      entire: 'ユニット全体', 'master-w-bath': 'バス付きマスターベッドルーム', 'master-wo-bath': 'マスターベッドルーム（バス共用）',
      'regular-bedroom': '普通の部屋', flexroom: 'フレックスルーム', other: 'その他の部屋',
    },
  },
  th: {
    title: 'หาเพื่อนร่วมห้อง',
    student: 'นักศึกษา',
    professional: 'คนทำงาน',
    female: 'หญิง',
    male: 'ชาย',
    from: (c) => `มาจาก${c}`,
    waitingAt: 'กำลังรอเพื่อนร่วมห้องที่',
    wants: (r) => `อยากได้${r}`,
    agent: (n) => `โพสต์โดยตัวแทนอสังหาริมทรัพย์ที่มีใบอนุญาต ${n} แทนลูกค้าของ Misaeng`,
    agentNoName: 'โพสต์โดยตัวแทนอสังหาริมทรัพย์ที่มีใบอนุญาตแทนลูกค้าของ Misaeng',
    ask: 'ถ้าอยากอยู่ด้วยกัน แสดงความคิดเห็นไว้ด้านล่างได้เลย ตัวแทนจะตอบกลับ — ชื่อและช่องทางติดต่อของลูกค้าจะไม่ถูกเปิดเผย',
    more: (n) => `และอีก ${n} แห่ง`,
    fields: {
      tech: 'เทคโนโลยี', finance: 'การเงิน', consulting: 'ที่ปรึกษา', healthcare: 'สุขภาพ', design: 'การออกแบบ',
      marketing: 'การตลาด', engineering: 'วิศวกรรม', education: 'การศึกษา', other: 'สายงานอื่น',
    },
    rooms: {
      entire: 'ทั้งยูนิต', 'master-w-bath': 'ห้องมาสเตอร์พร้อมห้องน้ำ', 'master-wo-bath': 'ห้องมาสเตอร์ (ใช้ห้องน้ำร่วม)',
      'regular-bedroom': 'ห้องนอนธรรมดา', flexroom: 'ห้องเฟล็กซ์', other: 'ห้องอื่น',
    },
  },
}

const INTL_LOCALE: Record<AgentPostLocale, string> = {
  en: 'en', ko: 'ko', vi: 'vi', 'zh-Hans': 'zh-Hans', 'zh-Hant': 'zh-Hant', ja: 'ja', th: 'th',
}

export function isAgentPostLocale(value: unknown): value is AgentPostLocale {
  return typeof value === 'string' && (AGENT_POST_LOCALES as readonly string[]).includes(value)
}

const str = (value: unknown, max = 400) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** "KR" → 🇰🇷 */
function flag(code: string | null): string {
  const c = String(code ?? '').toUpperCase()
  return /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : ''
}

export function countryLabel(code: string | null, locale: AgentPostLocale): string {
  const c = String(code ?? '').toUpperCase()
  if (!/^[A-Z]{2}$/.test(c)) return ''
  try {
    return new Intl.DisplayNames([INTL_LOCALE[locale]], { type: 'region' }).of(c) || c
  } catch {
    return c
  }
}

/** The intro in this language: its translation → English → as written (same order as the waiting-roommate sheet). */
export function introFor(profile: Pick<AgentRoommateProfileInput, 'intro' | 'introTranslations'>, locale: AgentPostLocale): string {
  const translations = profile.introTranslations ?? {}
  for (const key of [locale, 'en']) {
    const hit = str(translations[key], 2000)
    if (hit) return hit
  }
  return str(profile.intro, 2000)
}

/** The building name of a listing card ("The Eugene"), else its area. */
function listingName(listing: AgentRoommateListing): string {
  return str(listing.title, 120) || str(listing.area, 120)
}

/** Title in one language: "Looking for a roommate · The Eugene" (+N more when the client waits on several buildings). */
export function agentRoommateTitle(listings: AgentRoommateListing[], locale: AgentPostLocale): string {
  const t = TEXT[locale]
  const names = [...new Set(listings.map(listingName).filter(Boolean))]
  if (!names.length) return t.title
  return `${t.title} · ${names[0]}${names.length > 1 ? ` ${t.more(names.length - 1)}` : ''}`
}

/**
 * contentHtml in one language. listingHref(listing) → absolute link of the listing with the roommate picked.
 * Type · gender, school / field · home country · MBTI, the intro, the listing links, the agent line, how to ask.
 */
export function agentRoommateContentHtml(input: {
  profile: AgentRoommateProfileInput
  listings: AgentRoommateListing[]
  agentName: string
  locale: AgentPostLocale
  listingHref: (listing: AgentRoommateListing) => string
}): string {
  const { profile, listings, locale } = input
  const t = TEXT[locale]
  const kind = profile.type === 'student' ? t.student : profile.type === 'professional' ? t.professional : ''
  const gender = profile.gender === 'female' ? t.female : profile.gender === 'male' ? t.male : ''
  const affiliation =
    profile.type === 'student'
      ? str(profile.school, 160)
      : profile.type === 'professional' && profile.field
        ? (t.fields[profile.field.toLowerCase()] ?? str(profile.field, 80))
        : ''
  const country = countryLabel(profile.country, locale)
  const mbti = /^[EI][NS][TF][JP]$/.test(String(profile.mbti ?? '').toUpperCase()) ? String(profile.mbti).toUpperCase() : ''
  const intro = introFor(profile, locale)

  const publicLine = [kind, gender].filter(Boolean).join(' · ')
  const detailLine = [affiliation, country ? `${flag(profile.country)} ${t.from(country)}`.trim() : '', mbti]
    .filter(Boolean)
    .join(' · ')

  const items = listings.map((listing) => {
    const name = [listingName(listing), listing.unitNumber ? `#${String(listing.unitNumber).replace(/^#/, '')}` : '']
      .filter(Boolean)
      .join(' ')
    const room = listing.roomType && t.rooms[listing.roomType] ? ` — ${t.wants(t.rooms[listing.roomType])}` : ''
    return `<li><a href="${escapeHtml(input.listingHref(listing))}">${escapeHtml(name)}</a>${escapeHtml(room)}</li>`
  })

  const parts: string[] = []
  if (publicLine) parts.push(`<p><strong>${escapeHtml(publicLine)}</strong></p>`)
  if (detailLine) parts.push(`<p>${escapeHtml(detailLine)}</p>`)
  if (intro) parts.push(`<blockquote><p>${escapeHtml(intro).replace(/\n+/g, '<br>')}</p></blockquote>`)
  if (items.length) parts.push(`<p>${escapeHtml(t.waitingAt)}</p><ul>${items.join('')}</ul>`)
  const agentName = str(input.agentName, 80)
  parts.push(`<p>${escapeHtml(agentName ? t.agent(agentName) : t.agentNoName)}</p>`)
  parts.push(`<p>${escapeHtml(t.ask)}</p>`)
  return parts.join('')
}

/** Title + contentHtml in every app language. */
export function buildAgentRoommatePostTexts(input: {
  profile: AgentRoommateProfileInput
  listings: AgentRoommateListing[]
  agentName: string
  listingHref: (listing: AgentRoommateListing) => string
}): AgentRoommatePostTexts {
  const out = {} as AgentRoommatePostTexts
  for (const locale of AGENT_POST_LOCALES) {
    out[locale] = {
      title: agentRoommateTitle(input.listings, locale),
      contentHtml: agentRoommateContentHtml({ ...input, locale }),
    }
  }
  return out
}

function plainText(html: string) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

/** List-card summary from contentHtml (same 240-char cut as other posts). */
export function agentRoommateDescription(html: string): string {
  return plainText(html).slice(0, 240)
}

/** Absolute link of a listing (plain <a> in the body; every client already renders links). */
export function agentRoommateListingHref(siteUrl: string, city: string, listingId: string): string {
  const base = String(siteUrl || '').replace(/\/+$/, '')
  return `${base}/${city || 'nyc'}/housing/${encodeURIComponent(listingId)}`
}
