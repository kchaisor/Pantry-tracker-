# Pantry hosted test

Checklist for the Grok Build test deploy. The GitHub Pages app on `main` is unchanged.

## This migration

- [x] Types for the sheet row (`image_url` column N, `brand` column M) live in `src/lib/hosted/types.ts`.
- [x] Items are stored in the Grok Build Postgres database (`cursor-app.json` `"database": "postgres"`, `migrations/001_pantry_items.sql`). Local runs without `DATABASE_URL` use a file-backed PGlite database under `.data/` and refuse that fallback when `CURSOR_APP_ID` or `VERCEL` is set.
- [x] By default, the one-time import reads the bundled fixture without a network request. A remote override uses HTTP GET only (`SHEET_GET_METHOD`). It never calls the Apps Script POST path.
- [x] The Apps Script URL is not in the repo (`SYNC_TOKEN` is `REPLACE_WITH_TOKEN`). The default source is the bundled `public/fixtures/pantry-live-items.json`. Set `PANTRY_SHEET_GET_URL` to the phone’s sync URL if you want a live sheet read. That value must be the GET URL only.
- [x] Access is the private Grok Build app gate ("People you invite"). Every `/api` route requires the signed-in viewer from `cursor/identity.ts`. There is no `PANTRY_ALLOWLIST`.
- [x] Hosted UI keeps barcode scan, expiry autofill, crop-first photo OCR, thumbnails, and the Warm Studio / compact list / post-scan sheet. Sheet sync does not run in the hosted build (`VITE_HOSTED=true`), so the test app does not POST to the sheet.
- [x] OCR assets stay on `BASE_URL` (`/vendor/ppocr/` and `/vendor/tesseract/` when the host base is `/`). The service worker does not cache `/api/`.
- [ ] Optional: set `PANTRY_SHEET_GET_URL` before the first boot if the public fixture is not the sheet snapshot you want. The import runs once.

## Access

Publish the app with private visibility. Invite Kelvin and Emily from the app’s Access section in the Apps dashboard. Anyone the private gate admits, and whose signed-in viewer the API accepts, can read and write the shared pantry.
