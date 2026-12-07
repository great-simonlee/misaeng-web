import { loadCareers } from '@lib/careers/careers.server'

export const runtime = 'nodejs'
export const revalidate = 60

/**
 * GET /api/careers → { page, positions, source } — the Careers page text and the open positions in sort order (the
 * same loader /careers and /applicants render from). source 'fallback' = built-in copy (tables not created yet).
 * Public, cache-friendly (CDN 60 s + stale while revalidating).
 */
export async function GET() {
  const data = await loadCareers()
  return Response.json(data, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  })
}
