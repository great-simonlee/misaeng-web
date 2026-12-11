# Feed translation seed (owner 2026-12-11)

Puts every feed post from the 12-11 snapshot (35 Korean-space posts) into every community in that community's language,
with an English version viewable everywhere via the language switch:

- source posts (space ko, missing space = ko): `testData: true` + `translations.en`
- one copy per space: vi (Tiếng Việt), cn (简体中文), tw (繁體中文), ja (日本語) — translated title / body / poll options,
  `translations.en`, `testData: true`, `seedCopyOf: <source id>`, createdAt = source + 1 s, zero counts, no votes,
  comments, likes or saves

Data: `scripts/data/feed-seed-2026-12-11.json` (snapshot + translations). Idempotent: re-running skips copies that
already exist (`seedCopyOf` + `space`) and sources whose English translation is already current.

## Production (after the web deploy that supports zh-Hans / zh-Hant / ja content)

From `~/misaeng-web-v2` on the server:

```sh
node scripts/feed-translation-seed.mjs --apply
```

Run it without `--apply` first for a dry run. The script reads the shell env, then `--env <file>`, otherwise the first of
`.env.local`, `.env.production.local`, `.env.production`, `.env` in the current directory; it prints the Supabase URL
and "PRODUCTION" before doing anything. If the server keeps its env elsewhere, pass it: `--env /path/to/envfile`.
New copies show in the feed within 60 s (server list cache).

## Staging (local, .env.local = staging)

```sh
node scripts/feed-translation-seed.mjs --create-sources --apply   # also creates the 35 snapshot posts (refused on prod)
```

## Rebuilding the data file

```sh
node scripts/feed-translation-seed.mjs --build-data <snapshot.json> <translations.json>
node scripts/feed-translation-seed.mjs --self-check   # segments + sourceHash match src/lib/translations/content.ts
```

## Undo

All seed posts are marked. To remove the copies and the marks (Storage objects `community/<id>.json` in the housing bucket):

- delete every post JSON with `seedCopyOf` set (the 140 copies) — e.g. in the ERP / Supabase Storage UI, or a one-off
  script that lists `community/`, reads each JSON and DELETEs those with `seedCopyOf`
- on the source posts, remove `testData` (and `translations.en` if unwanted) — the posts themselves stay

On staging the 35 source posts were created by `--create-sources` and also carry `testData: true`, so deleting every
post with `testData: true` cleans staging completely. Do NOT do that on production: there the source posts are real.
