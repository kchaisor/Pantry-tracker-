import { describe, expect, it } from 'vitest'
import { fetchSheetPayload, importSheetItems, mapSheetPayload, SheetImportError } from './importMap.ts'
import fixture from '../../../public/fixtures/pantry-live-items.json' with { type: 'json' }
import { SHEET_GET_METHOD } from './sheetSource.ts'

const REMOTE_SHEET_URL = 'https://example.com/items.json'

const row = {
  id: 'item-1',
  name: 'Fish sauce',
  quantity: 50,
  unit: 'mL',
  category: 'Kitchen',
  expiryDate: null,
  notes: 'nearly empty',
  lowStockThreshold: 200,
  barcode: '012345678905',
  createdAt: 10,
  updatedAt: 20,
  deleted: false,
  brand: 'Three Crabs',
  image_url: 'https://homestock-thumbs.vercel.app/thumbs/fish.jpg',
}

describe('sheet import mapping', () => {
  it('maps column M brand and column N image_url onto pantry items', () => {
    const mapped = mapSheetPayload({ ok: true, items: [row] })
    expect(mapped.sourceCount).toBe(1)
    expect(mapped.items[0]).toMatchObject({
      id: 'item-1',
      name: 'Fish sauce',
      brand: 'Three Crabs',
      imageUrl: 'https://homestock-thumbs.vercel.app/thumbs/fish.jpg',
      quantity: 50,
      unit: 'ml',
      barcode: '0012345678905',
    })
    expect(mapped.items[0]?.deleted).toBeUndefined()
  })

  it('keeps tombstones and counts rows that cannot be stored', () => {
    const mapped = mapSheetPayload({
      ok: true,
      items: [row, { ...row, id: 'gone', name: 'Old oats', deleted: 'TRUE', image_url: '' }, { name: '' }],
    })
    expect(mapped.sourceCount).toBe(3)
    expect(mapped.items).toHaveLength(2)
    expect(mapped.items[1]).toMatchObject({ id: 'gone', deleted: true, imageUrl: undefined })
  })

  it('refuses a failed sync payload', () => {
    expect(() => mapSheetPayload({ ok: false, error: 'Unauthorized', items: [] })).toThrow(SheetImportError)
  })

  it('reads with GET and never another method', async () => {
    const calls: Array<{ url: string; method: string }> = []
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? '' })
      if (init?.method !== 'GET') throw new Error('refusing non-GET')
      return new Response(JSON.stringify({ ok: true, items: [row] }), { status: 200 })
    }) as typeof fetch

    const body = await fetchSheetPayload(REMOTE_SHEET_URL, fetchImpl)
    expect(calls).toEqual([{ url: REMOTE_SHEET_URL, method: SHEET_GET_METHOD }])
    expect(mapSheetPayload(body).items[0]?.brand).toBe('Three Crabs')
  })

  it('imports the bundled fixture by default without a network request', async () => {
    const noFetch = (async () => {
      throw new Error('default import must not fetch')
    }) as typeof fetch
    const expected = mapSheetPayload(fixture)
    expect(expected.sourceCount).toBeGreaterThan(0)
    expect(expected.items.length).toBeGreaterThan(0)
    // Items whose fixture id is not a UUID get a new id during normalisation.
    const withoutIds = (m: typeof expected) => ({
      sourceCount: m.sourceCount,
      items: m.items.map(({ id: _id, ...item }) => item),
    })
    const calls: string[] = []
    const tracked = (async (url: string) => {
      calls.push(url)
      return noFetch(url)
    }) as typeof fetch
    expect(withoutIds(await importSheetItems(undefined, tracked))).toEqual(withoutIds(expected))
    expect(withoutIds(await importSheetItems('  ', tracked))).toEqual(withoutIds(expected))
    expect(calls).toEqual([])
  })

  it('still reads an explicit override with GET', async () => {
    const calls: Array<{ url: string; method: string }> = []
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? '' })
      return new Response(JSON.stringify({ ok: true, items: [row] }), { status: 200 })
    }) as typeof fetch
    const mapped = await importSheetItems(REMOTE_SHEET_URL, fetchImpl)
    expect(calls).toEqual([{ url: REMOTE_SHEET_URL, method: SHEET_GET_METHOD }])
    expect(mapped.items[0]?.id).toBe('item-1')
  })
})
