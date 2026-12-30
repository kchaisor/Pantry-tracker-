import { normalizeItem } from '../backup.ts'
import type { ImportMapping } from './types.ts'
import bundledFixture from '../../../public/fixtures/pantry-live-items.json' with { type: 'json' }
import { BUNDLED_SHEET_SOURCE, SHEET_GET_METHOD, resolveSheetGetUrl } from './sheetSource.ts'

export class SheetImportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SheetImportError'
  }
}

export function mapSheetPayload(body: unknown): ImportMapping {
  if (!body || typeof body !== 'object') {
    throw new SheetImportError('Sheet payload was not an object')
  }
  const record = body as { ok?: boolean; error?: string; items?: unknown }
  if (record.ok === false) {
    throw new SheetImportError(record.error || 'Sheet payload was not ok')
  }
  if (!Array.isArray(record.items)) {
    throw new SheetImportError('Sheet payload missing items')
  }
  const items = []
  for (const row of record.items) {
    const item = normalizeItem(row)
    if (item) items.push(item)
  }
  return { sourceCount: record.items.length, items }
}

export async function fetchSheetPayload(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
  let res: Response
  try {
    res = await fetchImpl(url, { method: SHEET_GET_METHOD })
  } catch {
    throw new SheetImportError('Could not reach the sheet GET endpoint')
  }
  if (!res.ok) throw new SheetImportError(`Sheet GET HTTP ${res.status}`)
  try {
    return await res.json()
  } catch {
    throw new SheetImportError('Sheet GET returned invalid JSON')
  }
}

export async function importSheetItems(
  overrideUrl: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<ImportMapping> {
  const url = resolveSheetGetUrl(overrideUrl)
  if (url === BUNDLED_SHEET_SOURCE) return mapSheetPayload(structuredClone(bundledFixture))
  const body = await fetchSheetPayload(url, fetchImpl)
  return mapSheetPayload(body)
}
