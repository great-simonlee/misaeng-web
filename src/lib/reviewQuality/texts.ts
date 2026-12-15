/**
 * Review quality / review reward texts in all 7 app languages (owner 2026-12-15). Pure (no imports, tested).
 * Kept here instead of src/messages so the submit errors and the reward push read the same in every app language
 * (src/messages has ko / en / vi only for the API namespace).
 */
import type { ReviewQualityProblem } from './rules'

export const REVIEW_TEXT_LOCALES = ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th'] as const
export type ReviewTextLocale = (typeof REVIEW_TEXT_LOCALES)[number]

export function reviewTextLocale(value: unknown): ReviewTextLocale {
  return (REVIEW_TEXT_LOCALES as readonly string[]).includes(String(value)) ? (value as ReviewTextLocale) : 'en'
}

type Texts = {
  stage: string
  tips: string
  tooShort: string
  filler: string
  duplicate: string
  notConcreteJob: string
  notConcreteStatus: string
  rewardTitle: string
  rewardBody: string
  offerTitle: string
  offerBody: string
}

const TEXT: Record<ReviewTextLocale, Texts> = {
  ko: {
    stage: '{n}번째 단계의 「어땠나요?」',
    tips: '조언',
    tooShort: '{field}을(를) 조금만 더 자세히 적어 주세요 ({count}/{min}자).',
    filler: '{field}에 실제 경험을 적어 주세요. "없어요" 같은 답은 올릴 수 없어요.',
    duplicate: '{field}이(가) 다른 칸과 같은 내용이에요. 칸마다 다른 내용을 적어 주세요.',
    notConcreteJob: '받은 질문, 면접 형식(화상 · 대면 · 전화 · 과제), 시간이나 면접관 수 중 하나는 꼭 적어 주세요.',
    notConcreteStatus: '제출한 서류, 걸린 기간, 날짜, RFE 같은 구체적인 내용을 하나 이상 적어 주세요.',
    rewardTitle: '후기 보상으로 Premium 3개월이 시작됐어요',
    rewardBody: '{company} 후기가 후배들에게 큰 도움이 될 거예요. {until}까지 Premium을 쓸 수 있어요.',
    offerTitle: '합격 인증 보상으로 Premium 3개월이 더해졌어요',
    offerBody: '{company} 합격 인증 고마워요. {until}까지 Premium을 쓸 수 있어요.',
  },
  en: {
    stage: 'the "How did it go?" note of step {n}',
    tips: 'your advice',
    tooShort: 'Please add a little more detail to {field} ({count}/{min} characters).',
    filler: 'Please write your real experience in {field}. Answers like "nothing" can\'t be posted.',
    duplicate: '{field} repeats another field. Please write something different in each one.',
    notConcreteJob: 'Please include at least one concrete detail: a question you were asked, the format (video, in person, phone, take-home) or how long it took / how many interviewers.',
    notConcreteStatus: 'Please include at least one concrete detail: the documents you sent, how long it took, a date or RFE details.',
    rewardTitle: 'Your review earned you 3 months of Premium',
    rewardBody: 'Your {company} review will help a lot of people. Premium is yours until {until}.',
    offerTitle: 'Your offer verification added 3 more months of Premium',
    offerBody: 'Thanks for verifying your {company} offer. Premium is yours until {until}.',
  },
  vi: {
    stage: 'phần «Thế nào?» của bước {n}',
    tips: 'lời khuyên',
    tooShort: 'Hãy viết {field} chi tiết hơn một chút ({count}/{min} ký tự).',
    filler: 'Hãy viết trải nghiệm thật của bạn ở {field}. Không thể đăng câu trả lời kiểu "không có".',
    duplicate: '{field} trùng với một ô khác. Hãy viết nội dung khác nhau cho mỗi ô.',
    notConcreteJob: 'Hãy ghi ít nhất một chi tiết cụ thể: câu hỏi bạn nhận được, hình thức (video, trực tiếp, điện thoại, bài tập) hoặc thời lượng / số người phỏng vấn.',
    notConcreteStatus: 'Hãy ghi ít nhất một chi tiết cụ thể: giấy tờ đã nộp, thời gian xử lý, ngày tháng hoặc chi tiết RFE.',
    rewardTitle: 'Bài đánh giá của bạn được tặng 3 tháng Premium',
    rewardBody: 'Bài đánh giá về {company} sẽ giúp ích rất nhiều người. Bạn dùng Premium đến {until}.',
    offerTitle: 'Xác minh offer đã cộng thêm 3 tháng Premium',
    offerBody: 'Cảm ơn bạn đã xác minh offer của {company}. Bạn dùng Premium đến {until}.',
  },
  'zh-Hans': {
    stage: '第{n}步的“过程如何？”',
    tips: '建议',
    tooShort: '请把{field}写得更详细一些（{count}/{min} 字）。',
    filler: '请在{field}中写下你的真实经历。“没有”之类的回答无法发布。',
    duplicate: '{field}与另一栏内容相同。请在每一栏写不同的内容。',
    notConcreteJob: '请至少写一个具体细节：被问到的问题、面试形式（视频、现场、电话、作业）或时长 / 面试官人数。',
    notConcreteStatus: '请至少写一个具体细节：提交的材料、办理时长、日期或 RFE 详情。',
    rewardTitle: '你的评价获得了 3 个月 Premium',
    rewardBody: '你关于 {company} 的评价会帮到很多人。Premium 可使用到 {until}。',
    offerTitle: 'offer 认证为你再增加了 3 个月 Premium',
    offerBody: '感谢你认证 {company} 的 offer。Premium 可使用到 {until}。',
  },
  'zh-Hant': {
    stage: '第{n}步的「過程如何？」',
    tips: '建議',
    tooShort: '請把{field}寫得更詳細一些（{count}/{min} 字）。',
    filler: '請在{field}中寫下你的真實經歷。「沒有」之類的回答無法發布。',
    duplicate: '{field}與另一欄內容相同。請在每一欄寫不同的內容。',
    notConcreteJob: '請至少寫一個具體細節：被問到的問題、面試形式（視訊、現場、電話、作業）或時長 / 面試官人數。',
    notConcreteStatus: '請至少寫一個具體細節：提交的文件、辦理時長、日期或 RFE 詳情。',
    rewardTitle: '你的心得獲得了 3 個月 Premium',
    rewardBody: '你關於 {company} 的心得會幫到很多人。Premium 可使用到 {until}。',
    offerTitle: 'offer 認證為你再增加了 3 個月 Premium',
    offerBody: '感謝你認證 {company} 的 offer。Premium 可使用到 {until}。',
  },
  ja: {
    stage: 'ステップ{n}の「どうでしたか？」',
    tips: 'アドバイス',
    tooShort: '{field}をもう少し詳しく書いてください（{count}/{min}文字）。',
    filler: '{field}には実際の体験を書いてください。「なし」のような回答は投稿できません。',
    duplicate: '{field}がほかの欄と同じ内容です。欄ごとに違う内容を書いてください。',
    notConcreteJob: '聞かれた質問、面接の形式（オンライン・対面・電話・課題）、時間や面接官の人数のうち、少なくとも1つを書いてください。',
    notConcreteStatus: '提出した書類、かかった期間、日付、RFE の内容など、具体的なことを1つ以上書いてください。',
    rewardTitle: 'レビューの特典で Premium 3か月が始まりました',
    rewardBody: '{company} のレビューは多くの人の役に立ちます。Premium は {until} まで使えます。',
    offerTitle: '内定認証の特典で Premium が3か月延長されました',
    offerBody: '{company} の内定を認証してくれてありがとう。Premium は {until} まで使えます。',
  },
  th: {
    stage: 'ช่อง "เป็นอย่างไรบ้าง?" ของขั้นที่ {n}',
    tips: 'คำแนะนำ',
    tooShort: 'กรุณาเขียน{field}ให้ละเอียดขึ้นอีกนิด ({count}/{min} ตัวอักษร)',
    filler: 'กรุณาเขียนประสบการณ์จริงใน{field} คำตอบอย่าง "ไม่มี" โพสต์ไม่ได้',
    duplicate: '{field}ซ้ำกับช่องอื่น กรุณาเขียนเนื้อหาที่ต่างกันในแต่ละช่อง',
    notConcreteJob: 'กรุณาใส่รายละเอียดอย่างน้อยหนึ่งอย่าง: คำถามที่ถูกถาม รูปแบบ (วิดีโอ ตัวต่อตัว โทรศัพท์ การบ้าน) หรือระยะเวลา / จำนวนผู้สัมภาษณ์',
    notConcreteStatus: 'กรุณาใส่รายละเอียดอย่างน้อยหนึ่งอย่าง: เอกสารที่ยื่น ระยะเวลาที่ใช้ วันที่ หรือรายละเอียด RFE',
    rewardTitle: 'รีวิวของคุณได้รับ Premium 3 เดือน',
    rewardBody: 'รีวิว {company} ของคุณจะช่วยคนได้อีกมาก ใช้ Premium ได้ถึง {until}',
    offerTitle: 'การยืนยันข้อเสนองานเพิ่ม Premium อีก 3 เดือน',
    offerBody: 'ขอบคุณที่ยืนยันข้อเสนองานจาก {company} ใช้ Premium ได้ถึง {until}',
  },
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))
}

/** The submit error for a minimum-bar problem, in the app language. */
export function reviewQualityMessage(locale: unknown, board: 'job-review' | 'status', problem: ReviewQualityProblem): string {
  const text = TEXT[reviewTextLocale(locale)]
  const field = problem.field === 'stage' ? fill(text.stage, { n: (problem.stage ?? 0) + 1 }) : text.tips
  switch (problem.code) {
    case 'REVIEW_TOO_SHORT':
      return fill(text.tooShort, { field, count: problem.count ?? 0, min: problem.min ?? 0 })
    case 'REVIEW_FILLER':
      return fill(text.filler, { field })
    case 'REVIEW_DUPLICATE_TEXT':
      return fill(text.duplicate, { field })
    default:
      return board === 'job-review' ? text.notConcreteJob : text.notConcreteStatus
  }
}

const INTL: Record<ReviewTextLocale, string> = {
  ko: 'ko-KR', en: 'en-US', vi: 'vi-VN', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW', ja: 'ja-JP', th: 'th-TH',
}

export function formatRewardDate(iso: string, locale: unknown): string {
  const loc = reviewTextLocale(locale)
  return new Intl.DateTimeFormat(INTL[loc], { timeZone: 'America/New_York', year: 'numeric', month: 'long', day: 'numeric' }).format(
    new Date(iso),
  )
}

/** Push + inbox text when a review reward is granted. */
export function reviewRewardText(
  locale: unknown,
  input: { kind: 'quality' | 'offer'; company: string; until: string },
): { title: string; body: string } {
  const text = TEXT[reviewTextLocale(locale)]
  const company = input.company.trim() || (reviewTextLocale(locale) === 'ko' ? '이' : '')
  const values = { company, until: formatRewardDate(input.until, locale) }
  return input.kind === 'offer'
    ? { title: text.offerTitle, body: fill(text.offerBody, values).replace(/\s{2,}/g, ' ') }
    : { title: text.rewardTitle, body: fill(text.rewardBody, values).replace(/\s{2,}/g, ' ') }
}
