-- Misaeng agent listings: last-edited time (owner 2026-11-28, listing edit). Optional; staging and prod. Idempotent.
--
-- updated_at   set by PATCH /api/agents/listings/{id} (src/lib/agents/listings.server.ts editListing); null = never
--              edited. The server works before this runs: until the column exists it edits without it. Every edit is
--              also logged without SQL in misaeng_settings key 'agent_listing_edits:<listing id>'
--              ({ history: [{ at, by, changes }] }, newest first, last 50) — same pattern as agent_license_edits.

alter table misaeng_listings add column if not exists updated_at timestamptz;

notify pgrst, 'reload schema';
