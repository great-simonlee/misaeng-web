/**
 * Review quality — the minimum bar at submit + the composer's 구체성 meter (owner 2026-12-15).
 * Applies to NEW interview / job reviews (job-review) and visa / status reviews (status). Existing reviews are left
 * exactly as they are: the routes only check this on create, and on edits of reviews written under these rules.
 * Pure module (no imports): unit tested by rules.test.mjs; the apps carry a port of the same rules
 * (misaeng-app ReviewQuality.swift / ReviewQuality.kt) so the composer shows the same result while typing.
 *
 * Minimum bar (no "skip": every required free-text field must be really filled)
 *   job-review  every step's 「어땠나요?」 note ≥ 50 meaningful characters; advice (jobReviewTips) ≥ 30; and the
 *               notes + advice together carry at least one concrete element: a question asked, the format
 *               (in-person / video / phone / take-home / case …) or a duration / number of interviewers / rounds.
 *   status      advice (cptOptTips) ≥ 50; a step note, when written (optional there), ≥ 20; and the notes + advice
 *               carry a concrete element: a document / form, a processing time, a date or fee, or RFE / decision
 *               details.
 *   both        no filler ("없어요", "N/A", "không có", "无", "なし", "ไม่มี" …), no repeated characters / keyboard mash,
 *               no identical (copy-pasted) text in two fields. Repeated sentences inside one field count once.
 * Meaningful characters: trimmed, without whitespace or emoji, runs of the same character counted at most twice
 * ("ㅋㅋㅋㅋㅋ" → 2), a sentence repeated in the same field counted once. Same minimum in all 7 languages.
 */

export const REVIEW_QUALITY_BOARDS = ['job-review', 'status'] as const
export type ReviewQualityBoard = (typeof REVIEW_QUALITY_BOARDS)[number]

export const JOB_STAGE_NOTE_MIN = 50
export const JOB_TIPS_MIN = 30
export const STATUS_TIPS_MIN = 50
export const STATUS_STAGE_NOTE_MIN = 20

export const REVIEW_TOO_SHORT_CODE = 'REVIEW_TOO_SHORT'
export const REVIEW_FILLER_CODE = 'REVIEW_FILLER'
export const REVIEW_DUPLICATE_TEXT_CODE = 'REVIEW_DUPLICATE_TEXT'
export const REVIEW_NOT_CONCRETE_CODE = 'REVIEW_NOT_CONCRETE'

export type ReviewQualityCode =
  | typeof REVIEW_TOO_SHORT_CODE
  | typeof REVIEW_FILLER_CODE
  | typeof REVIEW_DUPLICATE_TEXT_CODE
  | typeof REVIEW_NOT_CONCRETE_CODE

export type ReviewQualityField = 'stage' | 'tips'

export type ReviewQualityProblem = {
  code: ReviewQualityCode
  /** Which field (stage = a timeline step's note; `stage` is its 0-based index in the order sent). */
  field?: ReviewQualityField
  stage?: number
  /** too short: the minimum and what was counted */
  min?: number
  count?: number
  /** duplicate: the other field */
  otherField?: ReviewQualityField
  otherStage?: number
}

export function isReviewQualityBoard(value: unknown): value is ReviewQualityBoard {
  return value === 'job-review' || value === 'status'
}

/** The free text of one review draft (plain text, HTML already removed). */
export type ReviewQualityInput = {
  board: ReviewQualityBoard
  /** Every timeline step's note, in the order sent (empty string = no note). */
  stageNotes: string[]
  tips: string
}

// MARK: counting

const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0e\ufe0f\u20e3]/gu
const SPACE = /\s+/gu
const PUNCT = /[\p{P}\p{S}]/gu

/** Text without emoji, whitespace collapsed, trimmed. */
function clean(text: string): string {
  return String(text ?? '').replace(EMOJI, ' ').replace(SPACE, ' ').trim()
}

/** Runs of 3+ of the same character → 2 (ㅋㅋㅋㅋ, !!!!, ...., aaaa). */
function collapseRuns(text: string): string {
  return Array.from(text)
    .reduce<{ out: string[]; last: string; run: number }>(
      (acc, ch) => {
        if (ch === acc.last) acc.run += 1
        else {
          acc.last = ch
          acc.run = 1
        }
        if (acc.run <= 2) acc.out.push(ch)
        return acc
      },
      { out: [], last: '', run: 0 },
    )
    .out.join('')
}

/** Sentences / lines of a field (split on . ! ? 。 ！ ？ and new lines). */
function sentences(text: string): string[] {
  return String(text ?? '')
    .split(/(?<=[.!?。！？])\s+|\n+|(?<=[。！？])/u)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Letters and digits only, lower case (for comparing text). */
export function comparable(text: string): string {
  return clean(text).toLowerCase().replace(PUNCT, '').replace(SPACE, '')
}

/** Meaningful characters (see the header): what the counters and minimums use. */
export function meaningfulLength(text: string): number {
  const seen = new Set<string>()
  let total = 0
  for (const sentence of sentences(clean(text))) {
    const key = comparable(sentence)
    // A sentence repeated in the same field counts once (copy-paste padding)
    if (key.length >= 6) {
      if (seen.has(key)) continue
      seen.add(key)
    }
    total += Array.from(collapseRuns(sentence.replace(SPACE, ''))).length
  }
  return total
}

// MARK: filler

/** Whole-field filler answers (compared without spaces / punctuation, lower case). 7 languages. */
const FILLER_ANSWERS = new Set(
  [
    // ko
    '없어요', '없어용', '없어여', '없음', '없습니다', '없다', '없어', '없네요', '딱히없어요', '딱히없음', '딱히없습니다', '특별히없어요',
    '특별한거없어요', '특별한건없어요', '별거없어요', '별로없어요', '몰라요', '모름', '모르겠어요', '기억안나요', '기억안남', '그냥그랬어요',
    '무난했어요', '좋았어요', '괜찮았어요', '별로였어요', '노코멘트', '패스', '생략', '테스트', '없슴', '업슴', '없서요', '굿', '화이팅', '파이팅',
    'ㅇㅇ', 'ㄴㄴ', 'ㅈㄱㄴ', '.', '-',
    // en
    'na', 'none', 'nothing', 'no', 'nope', 'idk', 'nothingspecial', 'nocomment', 'notapplicable', 'tbd', 'test', 'skip', 'pass',
    'nil', 'null', 'good', 'fine', 'ok', 'okay', 'same', 'sameasabove', 'asabove', 'nothingtoadd', 'noadvice', 'goodluck',
    'nothingreally', 'notreally', 'dontknow', 'idontknow', 'nothingmuch', 'itwasfine', 'itwasgood', 'asdf', 'lorem', 'loremipsum',
    // vi
    'khongco', 'khôngcó', 'không', 'khong', 'khôngbiết', 'khongbiet', 'khôngcógì', 'khongcogi', 'chưacó', 'bìnhthường', 'tốt',
    'khôngcógìđặcbiệt', 'nhưtrên',
    // zh-Hans / zh-Hant
    '无', '無', '没有', '沒有', '无可奉告', '無可奉告', '不知道', '没什么', '沒什麼', '还好', '還好', '略', '同上', '无建议', '無建議', '暂无', '暫無',
    // ja
    'なし', '特になし', 'ない', 'ありません', '特にありません', 'わからない', 'わかりません', '不明', '特に無し', '無し',
    // th
    'ไม่มี', 'ไม่รู้', 'ไม่มีอะไร', 'ผ่าน', 'เหมือนเดิม', 'ไม่มีครับ', 'ไม่มีค่ะ',
  ].map((s) => s.toLowerCase()),
)

/** Filler words that only pad (removed before checking what is left). */
const FILLER_TOKENS = /(없어요|없어용|없습니다|없음|딱히|특별히|그냥|정말|진짜|너무|ㅋ+|ㅎ+|ㅠ+|ㅜ+|n\/a|none|nothing|idk|lol|haha|không có|không|没有|沒有|无|なし|特に|ไม่มี|555+)/giu

const KEYBOARD_MASH = /(asdf|qwer|zxcv|hjkl|ㅁㄴㅇㄹ|ㅂㅈㄷㄱ|ㅋㅌㅊㅍ|1234|abcd|lorem ipsum)/giu
const JAMO = /[\u3131-\u318e]/gu

/** One field is filler: a stock "nothing" answer, repeated characters, keyboard mash, jamo only, or padded filler. */
export function isFillerText(text: string): boolean {
  const flat = comparable(text)
  // Only punctuation / symbols ("....", "-")
  if (!flat) return Boolean(clean(text))
  if (FILLER_ANSWERS.has(flat)) return true
  const chars = Array.from(flat)
  // ㅋㅋㅋㅋ / ㅠㅠ / ㅇㅇ … more than half bare jamo
  if ((flat.match(JAMO)?.length ?? 0) * 2 >= chars.length) return true
  if (chars.length >= 6) {
    // The same unit repeated (좋아요좋아요좋아요 / abcabcabc / ......)
    for (let unit = 1; unit <= Math.floor(chars.length / 3); unit += 1) {
      const piece = chars.slice(0, unit).join('')
      if (piece.repeat(Math.ceil(chars.length / unit)).slice(0, flat.length) === flat) return true
    }
    // Very few different characters (aaaaab, 1111112)
    const unique = new Set(chars).size
    if (chars.length >= 10 && unique <= 3) return true
    const counts = new Map<string, number>()
    for (const ch of chars) counts.set(ch, (counts.get(ch) ?? 0) + 1)
    if (chars.length >= 10 && Math.max(...counts.values()) / chars.length >= 0.5) return true
  }
  // Keyboard mash taking a third or more of the text
  const mash = (clean(text).toLowerCase().match(KEYBOARD_MASH) ?? []).join('')
  if (mash && Array.from(mash).length * 3 >= chars.length) return true
  // Padded filler: once the filler words are gone, almost nothing is left
  const rest = comparable(clean(text).replace(FILLER_TOKENS, ' '))
  if (rest.length < 4 && chars.length >= 4 && rest.length * 4 < chars.length) return true
  return false
}

// MARK: duplicates

/** Two fields with the same text (or one copied inside the other, ≥ 80 % of it). */
export function isDuplicateText(a: string, b: string): boolean {
  const x = comparable(a)
  const y = comparable(b)
  if (x.length < 10 || y.length < 10) return false
  if (x === y) return true
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length >= 20 && long.includes(short) && short.length / long.length >= 0.8
}

// MARK: concrete elements (7 languages)

const NUM = '(?:\\d+(?:[.,]\\d+)?|한|두|세|네|다섯|반|one|two|three|four|five|six|half an?|một|hai|ba|bốn|năm|一|二|两|兩|三|四|五|半)'

/** A question asked (quoted question, "물어봤어요", "asked me", "câu hỏi", "问了", "聞かれ", "ถามว่า" …). */
const QUESTION = new RegExp(
  [
    '[?？]', '질문', '물어', '물었', '묻더', '여쭤', '말해\\s?보라', '설명해\\s?보라', '자기소개', '지원\\s?동기',
    '\\basked\\b', '\\bquestions?\\b', 'tell me about', 'walk me through', 'why do you', 'why did you', 'how would you',
    'behavioral', '\\bstar\\b', 'câu hỏi', '\\bhỏi\\b', 'hỏi về', 'giới thiệu bản thân', '问题', '問題', '问了', '問了', '问我', '問我', '提问', '提問',
    '自我介绍', '自我介紹', '質問', '聞かれ', '訊かれ', '尋ねられ', '自己紹介', '志望動機', 'คำถาม', 'ถามว่า', 'ถามเกี่ยวกับ', 'แนะนำตัว',
  ].join('|'),
  'iu',
)

/** The interview format: in person / video / phone / take-home / case / coding test / panel … */
const FORMAT = new RegExp(
  [
    '화상', '대면', '비대면', '전화', '유선', '온사이트', '현장', '줌', '팀즈', '구글\\s?밋', '녹화', '과제', '케이스', '코딩\\s?테스트', '코테',
    '온라인\\s?테스트', '인적성', '화이트보드', '발표', '프레젠테이션', '패널', '그룹\\s?면접', '토론', '슈퍼데이', '오프라인', '본사',
    'zoom', 'teams', 'google meet', 'webex', 'hirevue', 'take[- ]?home', '\\bcase\\b', 'case study', 'on-?site', 'in[- ]person', 'video',
    'phone', 'virtual', 'coding (?:test|challenge|round)', '\\boa\\b', 'online assessment', 'whiteboard', 'presentation', 'panel',
    'group interview', 'superday', 'codesignal', 'hackerrank', 'leetcode', 'live coding', 'pair programming', 'recorded',
    'trực tiếp', 'trực tuyến', 'online', 'qua video', 'điện thoại', 'gọi điện', 'bài tập', 'bài test', 'phỏng vấn nhóm', 'thuyết trình',
    '视频', '視訊', '视讯', '电话', '電話', '线上', '線上', '现场', '現場', '面对面', '面對面', '笔试', '筆試', '群面', '案例', '机考', '機考', '白板', '演示',
    '対面', 'オンライン', '録画', '課題', 'ケース', 'グループ面接', 'グループディスカッション', '筆記', 'コーディング', 'プレゼン', 'ウェブ面接', 'web面接',
    'วิดีโอ', 'โทรศัพท์', 'ออนไลน์', 'ตัวต่อตัว', 'เคส', 'แบบทดสอบ', 'การบ้าน', 'นำเสนอ', 'สัมภาษณ์กลุ่ม',
  ].join('|'),
  'iu',
)

/** A duration, number of interviewers / rounds, or a 1:1 / panel size. */
const DURATION_OR_COUNT = new RegExp(
  [
    `${NUM}\\s?(?:분|시간|mins?\\b|minutes?|hours?|hrs?\\b|phút|tiếng|giờ|分钟|分鐘|小时|小時|分|時間|นาที|ชั่วโมง)`,
    `${NUM}\\s?(?:명|분의|people|persons?|interviewers?|người|位|人|名|คน)`,
    `${NUM}\\s?(?:라운드|차\\s?면접|번의|rounds?|stages?|vòng|轮|輪|次面试|次面試|回|รอบ)`,
    '\\d\\s?[:대對対]\\s?\\d', '일대일', '다대일', '다대다', 'one[- ]on[- ]one', '1[- ]on[- ]1', '一对一', '一對一', '1対1', 'kèm',
  ].join('|'),
  'iu',
)

/** Visa / status: a document or form, office, fee. */
const DOCUMENT = new RegExp(
  [
    '\\bi-?(?:20|94|9|765|983|797c?|129|130|140|131|485|539|601|864)\\b', '\\bds-?(?:2019|160)\\b', '\\bead\\b', '\\bsevis\\b', '\\brfe\\b',
    '\\bnoid\\b', 'receipt', 'biometric', 'passport', 'transcript', 'offer letter', 'employment (?:letter|verification)', 'pay ?stubs?',
    '\\bw-?2\\b', 'tax return', 'bank statement', '\\buscis\\b', 'embassy', 'consulate', 'appointment', '\\bdso\\b', 'international (?:student )?office',
    '\\blca\\b', 'petition', 'premium processing', 'lottery', 'registration', 'case status', 'approval notice', '\\bfee\\b', '\\$\\s?\\d',
    '\\d+\\s?(?:달러|불|usd|dollars?)', '바이오', '지문', '리시트', '접수증', '영수증', '여권', '성적표', '재직\\s?증명', '오퍼\\s?레터', '증명사진', '사진',
    '수수료', '대사관', '영사관', '인터뷰\\s?예약', '국제\\s?(?:학생)?\\s?(?:처|오피스|센터)', '추첨', '프리미엄\\s?프로세싱', '서류', '케이스\\s?넘버', '은행\\s?잔고',
    'hồ sơ', 'giấy', 'biên nhận', '\\bphí\\b', 'lãnh sự', 'đại sứ quán', 'hộ chiếu', 'bảng điểm', 'lấy dấu vân tay',
    '材料', '文件', '收据', '收據', '指纹', '指紋', '护照', '護照', '使馆', '使館', '领事馆', '領事館', '成绩单', '成績單', '费用', '費用', '抽签', '抽籤',
    '書類', '領収', 'パスポート', '大使館', '領事館', '手数料', '成績証明', '抽選', '申請書',
    'เอกสาร', 'ใบเสร็จ', 'พาสปอร์ต', 'หนังสือเดินทาง', 'สถานทูต', 'ค่าธรรมเนียม', 'ใบรับรอง',
  ].join('|'),
  'iu',
)

/** Visa / status: how long it took (3주 / 45 days / 2 tháng / 3个月 / 2ヶ月 / 3 เดือน, 만에 / took). */
const PROCESSING_TIME = new RegExp(
  [
    `${NUM}\\s?(?:일|주|개월|달|days?|weeks?|months?|business days|ngày|tuần|tháng|天|周|週|个月|個月|ヶ月|か月|カ月|日|วัน|สัปดาห์|เดือน)`,
    '만에', '걸렸', '걸려', '\\btook\\b', 'processing time', 'mất', '花了', '用了', 'かかり', 'かかった', 'ใช้เวลา',
  ].join('|'),
  'iu',
)

/** Visa / status: a date written in the text. */
const DATE_IN_TEXT = new RegExp(
  [
    '\\d{4}[-./]\\d{1,2}', '\\b\\d{1,2}/\\d{1,2}\\b', '\\d{1,2}\\s?월', '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s\\d{1,2}',
    'tháng\\s?\\d{1,2}', '\\d{1,2}\\s?月', 'มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม',
  ].join('|'),
  'iu',
)

/** Visa / status: RFE / decision details. */
const RFE_OR_DECISION = new RegExp(
  [
    '\\brfe\\b', 'request for evidence', '\\bnoid\\b', 'denied', 'denial', 'approved', 'approval', 'rejected', 'transferred',
    '보완', '추가\\s?서류', '거절', '거부', '승인', '반려', '이관', 'bổ sung', 'từ chối', 'được duyệt', 'chấp thuận',
    '补件', '補件', '补充材料', '補充材料', '拒签', '拒簽', '批准', '获批', '獲批', '追加書類', '却下', '承認', '許可',
    'เอกสารเพิ่มเติม', 'ปฏิเสธ', 'อนุมัติ',
  ].join('|'),
  'iu',
)

/** Prep resources (job advice): books, sites, practice … */
const PREP_RESOURCE = new RegExp(
  [
    'leetcode', 'glassdoor', 'blind', 'youtube', '유튜브', 'mock', '모의', '스터디', '책', '자료', '강의', '연습', 'practice', 'book', 'course',
    'website', 'tài liệu', 'luyện', 'sách', '资料', '資料', '练习', '練習', '书', '書', '模拟', '模擬', '参考書', '対策', 'แบบฝึก', 'หนังสือ', 'ฝึก',
  ].join('|'),
  'iu',
)

export type ReviewConcreteSignals = {
  question: boolean
  format: boolean
  durationOrCount: boolean
  document: boolean
  processingTime: boolean
  date: boolean
  rfe: boolean
  prepResource: boolean
}

export function concreteSignals(text: string): ReviewConcreteSignals {
  const value = clean(text)
  return {
    question: QUESTION.test(value),
    format: FORMAT.test(value),
    durationOrCount: DURATION_OR_COUNT.test(value),
    document: DOCUMENT.test(value),
    processingTime: PROCESSING_TIME.test(value),
    date: DATE_IN_TEXT.test(value),
    rfe: RFE_OR_DECISION.test(value),
    prepResource: PREP_RESOURCE.test(value),
  }
}

export function hasConcreteElement(board: ReviewQualityBoard, text: string): boolean {
  const s = concreteSignals(text)
  return board === 'job-review' ? s.question || s.format || s.durationOrCount : s.document || s.processingTime || s.date || s.rfe
}

// MARK: the bar

function stageMin(board: ReviewQualityBoard) {
  return board === 'job-review' ? JOB_STAGE_NOTE_MIN : STATUS_STAGE_NOTE_MIN
}

function tipsMin(board: ReviewQualityBoard) {
  return board === 'job-review' ? JOB_TIPS_MIN : STATUS_TIPS_MIN
}

/** Every problem of a draft, first one first (the routes answer with the first; the composer shows them all). */
export function reviewQualityProblems(input: ReviewQualityInput): ReviewQualityProblem[] {
  const problems: ReviewQualityProblem[] = []
  const board = input.board
  const notes = input.stageNotes.map((note) => String(note ?? ''))
  const tips = String(input.tips ?? '')
  const optionalNotes = board === 'status'

  notes.forEach((note, stage) => {
    if (optionalNotes && !comparable(note)) return
    if (isFillerText(note)) {
      problems.push({ code: REVIEW_FILLER_CODE, field: 'stage', stage })
      return
    }
    const count = meaningfulLength(note)
    if (count < stageMin(board)) problems.push({ code: REVIEW_TOO_SHORT_CODE, field: 'stage', stage, min: stageMin(board), count })
  })
  if (isFillerText(tips)) problems.push({ code: REVIEW_FILLER_CODE, field: 'tips' })
  else {
    const count = meaningfulLength(tips)
    if (count < tipsMin(board)) problems.push({ code: REVIEW_TOO_SHORT_CODE, field: 'tips', min: tipsMin(board), count })
  }

  // Copy-pasted text across fields
  const fields: { field: ReviewQualityField; stage?: number; text: string }[] = [
    ...notes.map((text, stage) => ({ field: 'stage' as const, stage, text })),
    { field: 'tips' as const, text: tips },
  ]
  outer: for (let i = 0; i < fields.length; i += 1) {
    for (let j = i + 1; j < fields.length; j += 1) {
      if (isDuplicateText(fields[i].text, fields[j].text)) {
        problems.push({
          code: REVIEW_DUPLICATE_TEXT_CODE,
          field: fields[j].field,
          ...(fields[j].stage != null ? { stage: fields[j].stage } : {}),
          otherField: fields[i].field,
          ...(fields[i].stage != null ? { otherStage: fields[i].stage } : {}),
        })
        break outer
      }
    }
  }

  if (!hasConcreteElement(board, [...notes, tips].join('\n'))) problems.push({ code: REVIEW_NOT_CONCRETE_CODE })
  return problems
}

/** The first problem, or null when the draft meets the bar. */
export function checkReviewQuality(input: ReviewQualityInput): ReviewQualityProblem | null {
  return reviewQualityProblems(input)[0] ?? null
}

/**
 * 구체성 meter (0–5 dots) — what the composer shows while typing.
 *   job-review: minimums met · a question · the format · a duration / count · advice with a resource or ≥ 80 chars
 *   status:     minimums met · a document · a processing time · a date or fee · RFE / decision detail or ≥ 120-char advice
 */
export function specificityScore(input: ReviewQualityInput): number {
  const text = [...input.stageNotes, input.tips].join('\n')
  const s = concreteSignals(text)
  const lengthsOK = !reviewQualityProblems(input).some((p) => p.code === REVIEW_TOO_SHORT_CODE || p.code === REVIEW_FILLER_CODE)
  const tipsLength = meaningfulLength(input.tips)
  const dots =
    input.board === 'job-review'
      ? [lengthsOK, s.question, s.format, s.durationOrCount, s.prepResource || tipsLength >= 80]
      : [lengthsOK, s.document, s.processingTime, s.date || /\$|달러|fee|phí|费|費|ค่า/iu.test(text), s.rfe || tipsLength >= 120]
  return dots.filter(Boolean).length
}

/** A stable hash input: the text that was scored (so a check can be matched to the saved review). */
export function reviewQualityText(input: ReviewQualityInput): string {
  return [input.board, ...input.stageNotes.map((n) => comparable(n)), comparable(input.tips)].join('\u0001')
}
