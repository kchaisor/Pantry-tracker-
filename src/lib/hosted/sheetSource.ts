/**
 * Source the one-time import uses.
 * The Apps Script deployment URL is not in the repo (SYNC_TOKEN is still
 * REPLACE_WITH_TOKEN; the phone keeps the real URL in localStorage).
 * By default the import reads the fixture bundled with the app, with no network request.
 * Override with PANTRY_SHEET_GET_URL. Remote callers must use GET and never POST.
 */
export const BUNDLED_SHEET_SOURCE = 'bundled:public/fixtures/pantry-live-items.json'

export const SHEET_GET_METHOD = 'GET' as const

export function resolveSheetGetUrl(override?: string | null): string {
  const trimmed = override?.trim()
  return trimmed || BUNDLED_SHEET_SOURCE
}
