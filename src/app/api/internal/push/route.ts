import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

import { invalidatePublicPostingsCache, listPublicPostings } from '@lib/supabase/jobPostings.server'
import { notifyUsers, notifyUsersInChunks } from '@lib/push/notify.server'
import { followersWhoSeePosting, postingFollowerAudience } from '@lib/push/postingAlerts.server'
import { isVerificationGateOn } from '@lib/verification/memberGate.server'
import { sendJobReviewTestPush } from '@lib/erp/notifyJobReview'
import { sendStaffPush } from '@lib/support/staffPush.server'
import { listCompanyFollowers } from '@lib/push/store.server'
import { broadcastDigest, type DigestKind } from '@lib/push/digestNotify.server'
import { isEmailConfigured, sendEmail } from '@lib/email/send.server'
import { getPublicProgram, invalidateProgramsCache, listProgramFollowers } from '@lib/supabase/programs.server'
import { claimFirstTime } from '@lib/push/postEngagementNotify.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Pushes triggered by Misaeng ERP Web (server to server). Header `x-internal-secret: $INTERNAL_PUSH_SECRET`.
 * { type: 'posting', postingId }                         — a posting was approved → followers of its company
 * { type: 'credit', uid, amount, balance, reason?, label? } — credits awarded by an admin
 * { type: 'verification', uid, kind: 'instagram', result: 'approved' | 'rejected' } — a verification was reviewed
 * { type: 'verification', uid, kind: 'school', result: 'added', schoolName } — the school this member requested was
 *   added in the ERP → that member only, in their app language
 * { type: 'job_review_test', email, source, orgId, target, post: { id, title, createdAt } } — admin test of the
 *   new-job-review push in the Misaeng ERP app, to that admin's own devices only (answers { devices, sent })
 * { type: 'postings_digest' | 'visa_news_digest' | 'visa_bulletin', title: {ko,en,vi,zh-Hans,zh-Hant,ja,th}, body: {…same},
 *   dedupeKey, (older ERP: ko + en only — the rest read en; each member gets their app language, owner 12-15)
 *   postingId? / newsId? } — the ERP's scheduled runs (Mon / Wed / Fri) and a Visa Bulletin publish → verified app
 *   users (school / approved workplace) + paid Premium members (lib/push/digestNotify.server.ts, verifiedAlertAudience)
 * { type: 'staff_email', to, subject, text, html } — a report mail from the ERP (scheduled runs) to a @misaeng.com
 *   address only, through Resend (answers { sent })
 * { type: 'program_open', programId, openKey, companyFollowers? } — a program tracker program flipped to open (ERP Jobs →
 *   Programs) → its followers ("notify me"), + the company's followers when companyFollowers is true. One push per
 *   open: openKey (the ERP's open_notified_at) is claimed once. Answers { sent, users }
 * { type: 'staff_alert', emails, title, body, data } — an ERP team alert (tour scheduled, new client, …) to the Misaeng
 *   ERP app; the ERP picks the recipients (internal staff only, never partners) and also sends it as Web Push
 */
/**
 * The ERP sends INTERNAL_POINTS_SECRET when it is set (same as the points routes), otherwise INTERNAL_PUSH_SECRET —
 * accept either, so posting / credit / verification / test pushes are not refused when the two differ.
 */
function authorized(request: Request) {
  const given = request.headers.get('x-internal-secret')?.trim() || ''
  if (!given) return false
  return [process.env.INTERNAL_PUSH_SECRET, process.env.INTERNAL_POINTS_SECRET]
    .map((value) => value?.trim() || '')
    .some((secret) => {
      // Byte lengths: a non-ASCII header of the same string length made timingSafeEqual throw (500 instead of 401)
      const a = Buffer.from(given)
      const b = Buffer.from(secret)
      return secret.length > 0 && a.length === b.length && timingSafeEqual(a, b)
    })
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>

  if (body.type === 'staff_email') {
    const to = String(body.to || '').trim().toLowerCase()
    const subject = String(body.subject || '').replace(/\s+/g, ' ').trim().slice(0, 200)
    const text = String(body.text || '').slice(0, 100_000)
    const html = String(body.html || '').slice(0, 300_000)
    // Internal mails only: never a member's address
    if (!/^[a-z0-9._%+-]+@misaeng\.com$/.test(to) || !subject || !text) {
      return NextResponse.json({ error: 'to (@misaeng.com), subject and text are required.' }, { status: 400 })
    }
    if (!isEmailConfigured()) return NextResponse.json({ sent: false, error: 'RESEND_API_KEY is not set.' })
    try {
      await sendEmail({ to, subject, text, html: html || `<pre>${text.replace(/</g, '&lt;')}</pre>` })
      return NextResponse.json({ sent: true })
    } catch (error) {
      return NextResponse.json({ sent: false, error: (error as Error)?.message || 'send failed' })
    }
  }

  if (body.type === 'staff_alert') {
    const emails = Array.isArray(body.emails) ? body.emails.filter((e): e is string => typeof e === 'string') : []
    const title = String(body.title || '').trim()
    if (!emails.length || !title) return NextResponse.json({ error: 'emails and title are required.' }, { status: 400 })
    const data = (body.data && typeof body.data === 'object' ? body.data : {}) as Record<string, unknown>
    const result = await sendStaffPush(emails.slice(0, 200), {
      title,
      body: String(body.body || ''),
      threadId: 'erp-alerts',
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v ?? '')])),
    })
    return NextResponse.json(result)
  }

  if (body.type === 'job_review_test') {
    const email = String(body.email || '').trim().toLowerCase()
    const source = (body.source || {}) as { source?: unknown; orgId?: unknown }
    const post = (body.post || {}) as { id?: unknown; title?: unknown; createdAt?: unknown }
    const target = body.target as { type?: unknown; id?: unknown } | null
    if (!email || typeof source.source !== 'string') {
      return NextResponse.json({ error: 'email and source are required.' }, { status: 400 })
    }
    const result = await sendJobReviewTestPush({
      email,
      source: { source: source.source, orgId: typeof source.orgId === 'string' ? source.orgId : null },
      target: target && typeof target.type === 'string' ? { type: target.type, id: String(target.id || target.type) } : null,
      post: {
        id: typeof post.id === 'string' ? post.id : null,
        title: String(post.title || 'Sample job review'),
        createdAt: Number(post.createdAt) || Date.now(),
      },
    })
    return NextResponse.json(result)
  }

  if (body.type === 'postings_digest' || body.type === 'visa_news_digest' || body.type === 'visa_bulletin') {
    const result = await broadcastDigest(body.type as DigestKind, body)
    return NextResponse.json(result, { status: 'error' in result ? 400 : 200 })
  }

  if (body.type === 'posting') {
    const postingId = String(body.postingId || '').trim()
    // The public list is cached for a minute: a posting the ERP approved just now is usually not in it yet, so a
    // miss reads the list again before giving up (otherwise followers never got the new-posting push).
    let posting = (await listPublicPostings()).find((p) => p.id === postingId)
    if (!posting) {
      invalidatePublicPostingsCache()
      posting = (await listPublicPostings()).find((p) => p.id === postingId)
    }
    if (!posting) return NextResponse.json({ sent: false, reason: 'not public' })
    const followers = await listCompanyFollowers(posting.company.id)
    // Verification gate (owner 12-11): verified followers only, after a 2-week grace with a one-time notice
    // (src/lib/push/postingAlerts.server.ts). Off → every follower, as before.
    const gateOn = await isVerificationGateOn()
    notifyUsersInChunks({
      type: 'posting',
      userIds: followers,
      // A job in Korea / Vietnam / Japan / Thailand / China / Taiwan: only followers in that country's space (+ Global)
      audience: async (ids) => postingFollowerAudience(await followersWhoSeePosting(ids, posting), gateOn),
      build: (t) => ({
        title: t('api.push.posting.title', { company: posting.company.name }),
        body: t('api.push.posting.body', { title: posting.title }),
        data: { type: 'posting', postingId: posting.id, companySlug: posting.company.slug },
        threadId: `company-${posting.company.slug}`,
      }),
    })
    return NextResponse.json({ sent: true, followers: followers.length })
  }

  if (body.type === 'program_open') {
    const programId = String(body.programId || '').trim()
    const openKey = String(body.openKey || '').trim()
    if (!programId || !openKey) return NextResponse.json({ error: 'programId and openKey are required.' }, { status: 400 })
    // The ERP changed it just now: read past the one-minute cache
    invalidateProgramsCache()
    let program = await getPublicProgram(programId)
    // Not open yet: maybe opened by a posting staff just linked / approved (owner 12-15: a linked, visible posting =
    // open) that the postings' one-minute cache doesn't have yet → read the postings again before giving up
    if (program && program.status !== 'open') {
      invalidatePublicPostingsCache()
      program = await getPublicProgram(programId)
    }
    if (!program) return NextResponse.json({ sent: false, reason: 'not public' })
    if (program.status !== 'open') return NextResponse.json({ sent: false, reason: 'not open' })
    if (!(await claimFirstTime(`program-open:${program.id}:${openKey}`))) {
      return NextResponse.json({ sent: false, reason: 'already sent' })
    }
    const followers = await listProgramFollowers(program.id)
    const companyFollowers = body.companyFollowers === true && program.companyId ? await listCompanyFollowers(program.companyId) : []
    const userIds = [...new Set([...followers, ...companyFollowers])]
    const gateOn = await isVerificationGateOn()
    notifyUsersInChunks({
      // Same switch as job posting alerts (Settings → Notifications → new postings)
      type: 'posting',
      userIds,
      audience: (ids) => postingFollowerAudience(ids, gateOn),
      build: (t) => ({
        title: t('api.push.programOpen.title', { company: program.companyName }),
        body: t('api.push.programOpen.body', { title: program.title }),
        data: { type: 'program', programId: program.id },
        threadId: `program-${program.id}`,
      }),
    })
    return NextResponse.json({ sent: true, users: userIds.length, followers: followers.length })
  }

  if (body.type === 'credit') {
    const uid = String(body.uid || '').trim()
    const amount = Math.trunc(Number(body.amount) || 0)
    if (!uid || amount <= 0) return NextResponse.json({ error: 'uid and a positive amount are required.' }, { status: 400 })
    const reason = String(body.reason || '').trim()
    notifyUsers({
      type: 'credit',
      userIds: [uid],
      build: (t) => {
        const key = `credit.ledger.reasons.${reason}`
        const label = reason && t(key) !== key ? t(key) : String(body.label || '')
        return {
          title: t('api.push.credit.title', { amount }),
          body: t('api.push.credit.body', { label, balance: Math.trunc(Number(body.balance) || 0) }),
          data: { type: 'credit' },
          threadId: 'credit',
        }
      },
    })
    return NextResponse.json({ sent: true })
  }

  if (body.type === 'verification') {
    const uid = String(body.uid || '').trim()
    const kind = String(body.kind || '').trim()
    // school: the school a member asked for was added in the ERP (owner 2026-12-24) — only that member is told
    if (uid && kind === 'school' && body.result === 'added') {
      const school = String(body.schoolName || '').replace(/\s+/g, ' ').trim().slice(0, 80)
      if (!school) return NextResponse.json({ error: 'schoolName is required.' }, { status: 400 })
      notifyUsers({
        type: 'account',
        userIds: [uid],
        build: (t) => ({
          title: t('api.push.verification.school.added.title', { school }),
          body: t('api.push.verification.school.added.body', { school }),
          data: { type: 'verification', kind },
          threadId: 'verification',
        }),
      })
      return NextResponse.json({ sent: true })
    }
    const result = body.result === 'approved' ? 'approved' : body.result === 'rejected' ? 'rejected' : null
    if (!uid || kind !== 'instagram' || !result) {
      return NextResponse.json({ error: 'uid, kind and result are required.' }, { status: 400 })
    }
    notifyUsers({
      type: 'account',
      userIds: [uid],
      build: (t) => ({
        title: t(`api.push.verification.${kind}.${result}.title`),
        body: t(`api.push.verification.${kind}.${result}.body`),
        data: { type: 'verification', kind },
        threadId: 'verification',
      }),
    })
    return NextResponse.json({ sent: true })
  }

  return NextResponse.json({ error: 'Unknown type.' }, { status: 400 })
}
