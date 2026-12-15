import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { getRequestT } from '@lib/i18n/server'
import { pointsErrorResponse, pointsJson } from '@lib/points/http.server'
import { askQuestion, askQuestions, listQuestions, questionsForPost, type AskInput } from '@lib/points/reviewQuestions.server'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'
import { personalInfoResponse } from '@lib/protect/personalInfoGuard.server'
import { getStoredCommunityPost } from '@lib/supabase/community.server'
import { isReviewSpaceLocked, REVIEW_PREMIUM_REQUIRED_CODE } from '@lib/community/reviewSpaceLock'
import { getReviewSpaceViewer } from '@lib/community/reviewSpaceLock.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Review Q&A (app).
 *   GET ?postId=        → { enabled, count, cost, reward, canAsk, isAuthor, remaining, mine[] } (signed out: count only)
 *   GET ?box=sent|received → { questions[] }
 *   POST { postId, question, topic?, context?, requestKey? } → { question } (30P held; same requestKey → same question)
 *   POST { postId, linkedin, questions: [{ question, topic?, context?, requestKey? }] (1–3) } → { questions[], failed, question }
 *        (linkedin required: 400 LINKEDIN_REQUIRED / LINKEDIN_INVALID; 409 QUESTIONS_CLOSED when the author turned questions off)
 *        (each question its own 30P hold; 409 INSUFFICIENT_POINTS / MONTHLY_CAP checked for the whole send first;
 *         403 PARENT_NOT_ALLOWED for parent accounts)
 */
export async function GET(request: Request) {
  const t = await getRequestT(request, 'api')
  try {
    const url = new URL(request.url)
    const postId = url.searchParams.get('postId')
    const user = await resolveAuthenticatedUser()
    if (postId) return pointsJson(await questionsForPost(user?.uid ?? null, postId))
    if (!user?.uid) return pointsJson({ error: t('common.loginRequired') }, 401)
    const box = url.searchParams.get('box') === 'received' ? 'received' : 'sent'
    return pointsJson({ questions: await listQuestions(user.uid, box) })
  } catch (error) {
    return pointsErrorResponse(t, error, 'points.loadFailed')
  }
}

export async function POST(request: Request) {
  const t = await getRequestT(request, 'api')
  try {
    const user = await resolveAuthenticatedUser()
    if (!user?.uid) return pointsJson({ error: t('common.loginRequired') }, 401)
    // 인증 게이트 (owner 12-11): 학교·직장 인증 회원만 (src/lib/verification/memberGate.server.ts)
    const gate = await requireVerifiedMember(user, t)
    if (gate) return gate
    const body = ((await request.json().catch(() => null)) || {}) as {
      postId?: string
      question?: string
      topic?: unknown
      context?: unknown
      requestKey?: unknown
      questions?: unknown
      linkedin?: unknown
    }
    // 다른 커뮤니티 후기 (owner 12-15): Premium 이 아니면 그 후기 작성자에게 묻지 못한다 (후기가 잠겨 있다)
    const target = body.postId ? await getStoredCommunityPost(String(body.postId)).catch(() => null) : null
    if (target && target.authorUid !== user.uid && isReviewSpaceLocked(target, await getReviewSpaceViewer(user))) {
      return pointsJson(
        { error: 'Premium is needed to read reviews from other communities.', code: REVIEW_PREMIUM_REQUIRED_CODE },
        403,
      )
    }
    // 개인정보 (owner 12-15, src/lib/protect/personalInfo.ts): 질문·맥락에 전화번호 · 이메일 · 면접관 실명 등
    const personalInfo = personalInfoResponse(t, 'qna', body.question, body.context, body.questions)
    if (personalInfo) return personalInfo
    // 1.0.7: { postId, questions: [{ question, topic?, context?, requestKey? }] } — 최대 3개, 질문마다 30P 홀드
    if (Array.isArray(body.questions)) {
      const result = await askQuestions({
        uid: user.uid,
        postId: String(body.postId || ''),
        items: body.questions.filter((item): item is AskInput => Boolean(item) && typeof item === 'object'),
        linkedin: body.linkedin,
      })
      return pointsJson({ ...result, question: result.questions[0] ?? null })
    }
    const question = await askQuestion({
      uid: user.uid,
      postId: String(body.postId || ''),
      question: String(body.question || ''),
      topic: body.topic,
      context: body.context,
      requestKey: body.requestKey,
    })
    return pointsJson({ question })
  } catch (error) {
    return pointsErrorResponse(t, error)
  }
}
