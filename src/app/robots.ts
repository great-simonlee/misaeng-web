import type { MetadataRoute } from 'next'

import { BRAND_CONFIG } from '@lib/brand'

/**
 * robots.txt (owner 2026-12-15, review data protection): crawlers may read the public pages but never the JSON APIs.
 * Review / visa review detail pages stay crawlable on purpose so crawlers see their `noindex` ([board]/[id]/page.tsx);
 * they render no review text on the server, and the API is rate limited and needs a signed-in member for bodies.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }],
    host: BRAND_CONFIG.siteUrl,
  }
}
