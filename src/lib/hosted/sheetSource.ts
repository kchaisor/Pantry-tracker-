/**
 * Public GET the one-time import uses.
 * The Apps Script deployment URL is not in the repo (`SYNC_TOKEN` is still
 * `REPLACE_WITH_TOKEN`; the phone keeps the real URL in localStorage).
 * This is the public `{ ok, items }` payload the app already GETs for `?fixture=live`.
 * Override with PANTRY_SHEET_GET_URL. Callers must use GET and never POST.
 */
export const PUBLIC_SHEET_GET_URL =
  'https://kchaisor.github.io/Pantry-tracker-/fixtures/pantry-live-items.json'

export const SHEET_GET_METHOD = 'GET' as const

export function resolveSheetGetUrl(override?: string | null): string {
  const trimmed = override?.trim()
  return trimmed || PUBLIC_SHEET_GET_URL
}
