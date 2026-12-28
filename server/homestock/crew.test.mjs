import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addItem, call, freshDb, snap } from './testkit.mjs'

let db
beforeEach(async () => {
  db = await freshDb()
  delete process.env.HOME_STOCK_CREW_TOKEN
})
afterEach(() => {
  delete process.env.HOME_STOCK_CREW_TOKEN
  return db.close()
})

describe('crew token', () => {
  const stock = (headers) =>
    call(db, 'POST', '/api/crew/stock', { updates: [] }, headers)

  it('accepts requests with no header when no token is configured', async () => {
    expect((await stock({})).status).toBe(200)
    expect((await stock({ 'X-Crew-Token': 'anything' })).status).toBe(200)
  })

  it('requires the matching token once configured', async () => {
    process.env.HOME_STOCK_CREW_TOKEN = 'test-token-value'
    expect((await stock({ 'X-Crew-Token': 'test-token-value' })).status).toBe(200)
    const wrong = await stock({ 'X-Crew-Token': 'nope' })
    expect(wrong.status).toBe(401)
    expect(wrong.body.error).toBe('crew_token_invalid')
    const missing = await stock({})
    expect(missing.status).toBe(401)
    expect(missing.body.error).toBe('crew_token_required')
    expect((await call(db, 'POST', '/api/crew/prices', { snapshots: [] }, { 'X-Crew-Token': 'nope' })).status).toBe(401)
  })

  it('does not gate the normal app endpoints', async () => {
    process.env.HOME_STOCK_CREW_TOKEN = 'test-token-value'
    expect((await call(db, 'GET', '/api/items')).status).toBe(200)
  })
})

describe('POST /api/crew/stock', () => {
  it('updates by id or case-insensitive name and reports per row', async () => {
    const a = await addItem(db, { name: 'Huggies' })
    await addItem(db, { name: 'Oats', category: 'Pantry' })
    const res = await call(db, 'POST', '/api/crew/stock', {
      updates: [
        { item_id: a.id, stock_status: 'low', pack_count: 2 },
        { name: '  oATS ', stock_status: 'out' },
        { name: 'Mystery', stock_status: 'low' },
        { item_id: 'nope', stock_status: 'low' },
        { name: 'Oats', stock_status: 'empty' },
        { stock_status: 'low' },
        { name: 'Oats' },
      ],
    })
    expect(res.status).toBe(200)
    const r = res.body.results
    expect(r.map((x) => x.status)).toEqual(['updated', 'updated', 'rejected', 'rejected', 'rejected', 'rejected', 'rejected'])
    expect(r[0].item).toMatchObject({ stock_status: 'low', pack_count: 2 })
    expect(r[1].item).toMatchObject({ name: 'Oats', stock_status: 'out' })
    expect(r.slice(2).map((x) => x.reason)).toEqual([
      'unknown_item', 'unknown_item', 'validation_failed', 'missing_identifier', 'nothing_to_update',
    ])
    expect(res.body).toMatchObject({ updated: 2, created: 0, rejected: 5 })
    expect((await call(db, 'GET', '/api/items')).body.items).toHaveLength(2)
  })

  it('creates an unknown item only when a valid category is given', async () => {
    const res = await call(db, 'POST', '/api/crew/stock', {
      updates: [
        { name: 'Bin bags', stock_status: 'low', category: 'Household' },
        { name: 'Bad cat', stock_status: 'low', category: 'Garage' },
      ],
    })
    expect(res.body.results[0]).toMatchObject({ status: 'created', item: { name: 'Bin bags', category: 'Household', stock_status: 'low', is_demo: false } })
    expect(res.body.results[1].status).toBe('rejected')
    expect((await call(db, 'GET', '/api/items')).body.items).toHaveLength(1)
  })

  it('rejects a non-array body', async () => {
    expect((await call(db, 'POST', '/api/crew/stock', { updates: 'x' })).status).toBe(400)
  })
})

describe('POST /api/crew/prices', () => {
  it('accepts good rows, rejects the 3 bad kinds with reasons, and flags new deals', async () => {
    const item = await addItem(db, { name: 'Nappies', target_unit_price: 0.4 })
    const res = await call(db, 'POST', '/api/crew/prices', {
      snapshots: [
        { item_id: item.id, ...snap({ unit_price: 0.45 }) },
        { name: 'nappies', ...snap({ store: 'Big W', unit_price: 0.38 }) },
        { item_id: item.id, ...snap({ in_stock: false }) },
        { item_id: item.id, ...snap({ store: 'Amazon AU', unit_price: 0.2 }) },
        { item_id: item.id, ...snap({ unit_price: 0.1, is_subscribe_and_save: true }) },
        { item_id: 'nope', ...snap() },
      ],
    })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ accepted: 2, rejected: 4 })
    expect(res.body.results.map((r) => r.reason ?? r.status)).toEqual([
      'accepted', 'accepted', 'out_of_stock', 'unnamed_seller', 'subscribe_and_save', 'unknown_item',
    ])
    expect(res.body.deal_flags).toHaveLength(1)
    expect(res.body.deal_flags[0]).toMatchObject({ item_id: item.id, store: 'Big W', unit_price: 0.38 })

    // A second cheap price does not re-flag an already beaten target.
    const again = await call(db, 'POST', '/api/crew/prices', {
      snapshots: [{ item_id: item.id, ...snap({ store: 'Coles', unit_price: 0.35 }) }],
    })
    expect(again.body.deal_flags).toEqual([])
  })

  it('rejects a non-array body and oversized batches', async () => {
    expect((await call(db, 'POST', '/api/crew/prices', {})).status).toBe(400)
    const big = { snapshots: Array.from({ length: 501 }, () => ({})) }
    expect((await call(db, 'POST', '/api/crew/prices', big)).status).toBe(413)
  })
})
