# Pantry hosted test

Checklist for the Grok Build test deploy. The GitHub Pages app on `main` is unchanged.

## This migration

- [x] Types for the sheet row (`image_url` column N, `brand` column M) live in `src/lib/hosted/types.ts`.
- [x] Items are stored in the Grok Build Postgres database (`cursor-app.json` `"database": "postgres"`, `migrations/001_pantry_items.sql`). Local runs without `DATABASE_URL` use a file-backed PGlite database under `.data/` and refuse that fallback when `CURSOR_APP_ID` or `VERCEL` is set.
- [x] One-time import uses HTTP GET only (`SHEET_GET_METHOD`). It never calls the Apps Script POST path.
- [x] The Apps Script URL is not in the repo (`SYNC_TOKEN` is `REPLACE_WITH_TOKEN`). The default GET target is the public payload the app already fetches: `https://kchaisor.github.io/Pantry-tracker-/fixtures/pantry-live-items.json`. Set `PANTRY_SHEET_GET_URL` to the phone’s sync URL if you want a live sheet read. That value must be the GET URL only.
- [x] Sign-in uses the Grok Build identity header (`x-cursor-identity-v2`) via `server/cursor/identity.ts`. Signed-out visitors see only the sign-in screen.
- [x] Allowlist: `PANTRY_ALLOWLIST`, comma-separated emails. Placeholder: `REPLACE_WITH_KELVIN_EMAIL,REPLACE_WITH_EMILY_EMAIL`. Placeholders and blank tokens do not grant access. An empty allowlist refuses everyone.
- [x] Hosted UI keeps barcode scan, expiry autofill, crop-first photo OCR, thumbnails, and the Warm Studio / compact list / post-scan sheet. Sheet sync does not run in the hosted build (`VITE_HOSTED=true`), so the test app does not POST to the sheet.
- [x] OCR assets stay on `BASE_URL` (`/vendor/ppocr/` and `/vendor/tesseract/` when the host base is `/`). The service worker does not cache `/api/`.
- [ ] Fill `PANTRY_ALLOWLIST` in the app’s Grok Build secrets with Kelvin’s and Emily’s real account emails, then publish again.
- [ ] Optional: set `PANTRY_SHEET_GET_URL` before the first boot if the public fixture is not the sheet snapshot you want. The import runs once.

## Configure Kelvin and Emily

In the app’s secrets (Apps dashboard), set:

`PANTRY_ALLOWLIST=REPLACE_WITH_KELVIN_EMAIL,REPLACE_WITH_EMILY_EMAIL`

Replace the two tokens with the email addresses on their Grok Build accounts. Do not commit the value.
