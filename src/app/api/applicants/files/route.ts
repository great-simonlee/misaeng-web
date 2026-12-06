import { getClientIp } from '@lib/consent/requestMeta'
import { createWindowLimiter, fail, isPdf, json, PDF_MAX_BYTES, storeFailure } from '@lib/applicants/guard.server'
import { applicantForSession, updateApplicant, uploadPdf } from '@lib/applicants/store.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ipLimited = createWindowLimiter(10 * 60_000, 10)

async function readPdf(value: FormDataEntryValue | null) {
  if (!value || typeof value === 'string') return { error: 'missing' as const }
  if (value.size > PDF_MAX_BYTES) return { error: 'too_large' as const }
  const bytes = new Uint8Array(await value.arrayBuffer())
  if (bytes.length > PDF_MAX_BYTES) return { error: 'too_large' as const }
  if (!isPdf(bytes)) return { error: 'not_pdf' as const }
  return { bytes }
}

/**
 * Step 3: multipart { sessionToken, resume (PDF), coverLetter (PDF) } → 200 { ok } · 400 · 401 · 413
 * Only after email verification. PDF only (checked by the "%PDF-" header), 5 MB each, stored in the private
 * `applicants` bucket under applicants/<id>/. A new upload replaces the previous files.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)
  const length = Number(request.headers.get('content-length') || 0)
  if (length > PDF_MAX_BYTES * 2 + 64 * 1024) return fail('FILE_TOO_LARGE', 'Each file must be 5 MB or smaller.', 413)

  const form = await request.formData().catch(() => null)
  if (!form) return fail('INVALID_INPUT', 'Please attach your resume and cover letter as PDF files.')
  try {
    const applicant = await applicantForSession(String(form.get('sessionToken') || ''))
    if (!applicant) return fail('SESSION_EXPIRED', 'Your session has expired. Please verify your email again.', 401)

    const resume = await readPdf(form.get('resume'))
    const cover = await readPdf(form.get('coverLetter'))
    for (const file of [resume, cover]) {
      if (file.error === 'missing') return fail('FILES_REQUIRED', 'Please attach your resume and cover letter as PDF files.')
      if (file.error === 'too_large') return fail('FILE_TOO_LARGE', 'Each file must be 5 MB or smaller.', 413)
      if (file.error === 'not_pdf') return fail('NOT_PDF', 'Only PDF files are accepted.')
    }

    const stamp = Date.now()
    const resumePath = `${applicant.id}/resume-${stamp}.pdf`
    const coverPath = `${applicant.id}/cover-letter-${stamp}.pdf`
    await uploadPdf(resumePath, resume.bytes!)
    await uploadPdf(coverPath, cover.bytes!)
    await updateApplicant(applicant.id, {
      resume_path: resumePath,
      cover_letter_path: coverPath,
      files_uploaded_at: new Date().toISOString(),
    })
    return json({ ok: true })
  } catch (error) {
    return storeFailure(error, 'files')
  }
}
