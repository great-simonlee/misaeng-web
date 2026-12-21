/**
 * Misaeng ERP Web origin (no trailing slash). ERP_BASE_URL, falling back to the old ELLIEO_ERP_BASE_URL name so
 * deployments that still set only that keep working.
 */
export function erpBaseUrl(): string {
  return (process.env.ERP_BASE_URL || process.env.ELLIEO_ERP_BASE_URL || 'https://ellieo.io').replace(/\/+$/, '')
}
