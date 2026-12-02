export type SchoolRegistrationRequestInput = {
  schoolName: string
  emailDomain: string
}

/**
 * "School not listed" request. Same server route as the app: it stores the request (ERP → Misaeng → Schools)
 * and mails the team. The browser no longer calls EmailJS itself, so the account can require the private key.
 */
export async function sendSchoolRegistrationRequest(input: SchoolRegistrationRequestInput) {
  const res = await fetch('/api/app/school-registration', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schoolName: input.schoolName.trim(), emailDomain: input.emailDomain.trim().toLowerCase() }),
  })
  const data = (await res.json().catch(() => null)) as { error?: string } | null
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
}
