import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CATEGORIES } from './validation.mjs'
import { seedDemoIfNeeded } from './seed.mjs'
import { addItem, call, freshDb, snap, url } from './testkit.mjs'

let db
beforeEach(async () => {
  db = await freshDb()
})
afterEach(() => db.close())

describe('item validation', () => {
  it('has the six fixed categories', () => {
    expect(CATEGORIES).toEqual([
      'Pantry',
      'Fridge & Freezer',
      'Bathroom',
      'Baby & Nappies',
      'Cleaning & Laundry',
      'Household',
    ])
  })

  it('rejects unknown categories, statuses, modes and negative numbers on create', async () => {
    const bad = [
      { name: 'x', category: 'Garage' },
      { name: 'x', category: 'Pantry', stock_status: 'empty' },
      { name: 'x', category: 'Pantry', order_mode: 'auto_buy' },
      { name: 'x', category: 'Pantry', pack_count: -1 },
      { name: 'x', category: 'Pantry', pack_count: 1.5 },
      { name: 'x', category: 'Pantry', target_unit_price: -0.1 },
      { name: '  ', category: 'Pantry' },
      { category: 'Pantry' },
    ]
    for (const body of bad) {
      const res = await call(db, 'POST', '/api/items', body)
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(res.body.error).toBe('validation_failed')
      expect(res.body.errors.length).toBeGreaterThan(0)
    }
  })

  it('validates on PATCH too and rejects duplicate names', async () => {
    const item = await addItem(db)
    expect((await call(db, 'PATCH', `/api/items/${item.id}`, { category: 'Garage' })).status).toBe(400)
    expect((await call(db, 'PATCH', `/api/items/${item.id}`, {})).status).toBe(400)
    expect((await call(db, 'PATCH', '/api/items/nope', { stock_status: 'low' })).status).toBe(404)
    const dup = await call(db, 'POST', '/api/items', { name: 'TEST NAPPIES', category: 'Pantry' })
    expect(dup.status).toBe(409)
  })

  it('creates with defaults', async () => {
    const item = await addItem(db, { name: 'Soap', category: 'Bathroom', target_unit_price: undefined, unit_label: undefined })
    expect(item).toMatchObject({ stock_status: 'plenty', order_mode: 'store_basket', pack_count: null, is_demo: false })
  })
})

describe('pack counter', () => {
  it('increments, decrements and clamps at 0', async () => {
    const item = await addItem(db, { pack_count: 1 })
    const patch = (body) => call(db, 'PATCH', `/api/items/${item.id}`, body)
    expect((await patch({ packDelta: 2 })).body.item.pack_count).toBe(3)
    expect((await patch({ packDelta: -1 })).body.item.pack_count).toBe(2)
    expect((await patch({ packDelta: -10 })).body.item.pack_count).toBe(0)
    expect((await patch({ packDelta: 1 })).body.item.pack_count).toBe(1)
    expect((await patch({ packDelta: 1.5 })).status).toBe(400)
    expect((await patch({ packDelta: 1, pack_count: 4 })).status).toBe(400)
  })

  it('treats a missing count as 0 and supports 1-tap stock status', async () => {
    const item = await addItem(db)
    const res = await call(db, 'PATCH', `/api/items/${item.id}`, { packDelta: -1, stock_status: 'out' })
    expect(res.body.item).toMatchObject({ pack_count: 0, stock_status: 'out' })
  })
})

describe('snapshot rejections', () => {
  let item
  const post = (body) => call(db, 'POST', `/api/items/${item.id}/snapshots`, body)
  beforeEach(async () => {
    item = await addItem(db)
  })

  it('accepts a normal in-stock snapshot', async () => {
    const res = await post(snap())
    expect(res.status).toBe(201)
    expect(res.body.snapshot).toMatchObject({ store: 'Coles', unit_price: 0.5, unit_label: '$/nappy' })
  })

  it('rejects out of stock', async () => {
    const res = await post(snap({ in_stock: false }))
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ error: 'snapshot_rejected', reason: 'out_of_stock' })
  })

  it('rejects unnamed sellers on marketplaces and placeholder sellers elsewhere', async () => {
    const cases = [
      snap({ store: 'Amazon AU' }),
      snap({ store: 'Amazon AU', seller_name: null }),
      snap({ store: 'Amazon AU', seller_name: '   ' }),
      snap({ store: 'amazon', seller_name: 'Unknown' }),
      snap({ store: 'eBay', seller_name: 'third party seller' }),
      snap({ store: 'eBay', seller_name: 'N/A' }),
      snap({ store: 'Coles', seller_name: '' }),
      snap({ store: 'Big W', seller_name: 'unknown' }),
    ]
    for (const body of cases) {
      const res = await post(body)
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(res.body.reason).toBe('unnamed_seller')
    }
  })

  it('accepts named sellers and no seller at non-marketplace stores', async () => {
    expect((await post(snap({ store: 'Amazon AU', seller_name: 'Amazon AU' }))).status).toBe(201)
    expect((await post(snap({ store: 'eBay', seller_name: 'bulk_power_au' }))).status).toBe(201)
    expect((await post(snap({ store: 'Chemist Warehouse' }))).status).toBe(201)
  })

  it('rejects Subscribe & Save by flag or by URL', async () => {
    const flag = await post(snap({ is_subscribe_and_save: true }))
    expect(flag.status).toBe(400)
    expect(flag.body.reason).toBe('subscribe_and_save')
    for (const product_url of [
      'https://www.amazon.com.au/gp/subscribe-and-save/x',
      'https://www.amazon.com.au/dp/B0123?snsDetail=1',
      'https://www.amazon.com.au/dp/B0123?ref=sns_dp',
      'https://shop.example.com/Subscribe%20%26%20Save/p',
    ]) {
      const res = await post(snap({ product_url }))
      expect(res.body.reason, product_url).toBe('subscribe_and_save')
    }
  })

  it('reports every reason and stores nothing for rejected rows', async () => {
    const res = await post(snap({ store: 'Amazon AU', in_stock: false, is_subscribe_and_save: true }))
    expect(res.body.reasons).toEqual(['out_of_stock', 'subscribe_and_save', 'unnamed_seller'])
    const rows = await db.query('select count(*)::int as n from price_snapshots')
    expect(rows.rows[0].n).toBe(0)
  })

  it('rejects malformed fields and unit label mismatches', async () => {
    expect((await post(snap({ in_stock: undefined }))).body.reason).toBe('invalid_field')
    expect((await post(snap({ product_url: 'not a url' }))).body.reason).toBe('invalid_field')
    expect((await post(snap({ unit_price: -1 }))).body.reason).toBe('invalid_field')
    expect((await post(snap({ unit_label: '$/roll' }))).body.reason).toBe('unit_label_mismatch')
  })
})

describe('deals', () => {
  it('uses the best latest price per store and sorts beaten targets first', async () => {
    const a = await addItem(db, { name: 'A not beaten', target_unit_price: 0.3 })
    const b = await addItem(db, { name: 'B beaten', target_unit_price: 0.5 })
    const c = await addItem(db, { name: 'C no snapshots', target_unit_price: 0.5 })
    const add = (id, body) => call(db, 'POST', `/api/items/${id}/snapshots`, body)
    await add(a.id, snap({ unit_price: 0.4 }))
    await add(b.id, snap({ store: 'Coles', unit_price: 0.45, checked_at: '2026-01-01T00:00:00Z' }))
    await add(b.id, snap({ store: 'Woolworths', unit_price: 0.6 }))

    const { body } = await call(db, 'GET', '/api/deals')
    expect(body.deals.map((d) => d.name)).toEqual(['B beaten', 'A not beaten', 'C no snapshots'])
    expect(body.deals[0]).toMatchObject({ target_beaten: true })
    expect(body.deals[0].best_snapshot).toMatchObject({ store: 'Coles', unit_price: 0.45 })
    expect(body.deals[1].target_beaten).toBe(false)
    expect(body.deals[2]).toMatchObject({ best_snapshot: null, target_beaten: false })

    // Coles raises its price: the older cheap Coles snapshot no longer counts.
    await add(b.id, snap({ store: 'Coles', unit_price: 0.7 }))
    const again = await call(db, 'GET', '/api/deals')
    expect(again.body.deals.find((d) => d.item_id === b.id)).toMatchObject({ target_beaten: false })
    void c
  })

  it('treats a price exactly at target as beaten', async () => {
    const item = await addItem(db, { target_unit_price: 0.5 })
    await call(db, 'POST', `/api/items/${item.id}/snapshots`, snap({ unit_price: 0.5 }))
    expect((await call(db, 'GET', '/api/deals')).body.deals[0].target_beaten).toBe(true)
  })
})

describe('restock queue', () => {
  const reasons = async () =>
    Object.fromEntries(
      (await call(db, 'GET', '/api/restock')).body.stockUpNow
        .concat((await call(db, 'GET', '/api/restock')).body.storeBaskets.flatMap((b) => b.items))
        .map((q) => [q.name, q.reason]),
    )

  it('assigns low_stock, out_of_stock, target_price_hit and both, and updates live', async () => {
    const low = await addItem(db, { name: 'low', stock_status: 'low' })
    await addItem(db, { name: 'out', stock_status: 'out' })
    const hit = await addItem(db, { name: 'hit', target_unit_price: 0.5 })
    const both = await addItem(db, { name: 'both', stock_status: 'low', target_unit_price: 0.5 })
    await addItem(db, { name: 'fine', target_unit_price: 0.5 })
    for (const id of [hit.id, both.id]) await call(db, 'POST', `/api/items/${id}/snapshots`, snap({ unit_price: 0.4 }))

    expect(await reasons()).toEqual({ low: 'low_stock', out: 'out_of_stock', hit: 'target_price_hit', both: 'both' })

    await call(db, 'PATCH', `/api/items/${low.id}`, { stock_status: 'plenty' })
    expect((await reasons()).low).toBeUndefined()
  })

  it('splits stock_up_now from store baskets and sums best prices per store', async () => {
    const nappies = await addItem(db, { name: 'nappies', stock_status: 'low', order_mode: 'stock_up_now' })
    const milk = await addItem(db, { name: 'milk', stock_status: 'low', preferred_stores: ['Coles'] })
    const eggs = await addItem(db, { name: 'eggs', stock_status: 'out', preferred_stores: ['coles'] })
    const bread = await addItem(db, { name: 'bread', stock_status: 'low' })
    const noStore = await addItem(db, { name: 'mystery', stock_status: 'low' })
    const add = (id, body) => call(db, 'POST', `/api/items/${id}/snapshots`, snap(body))
    await add(nappies.id, { store: 'Amazon AU', seller_name: 'Amazon AU', unit_price: 0.5, price_aud: 44.8, product_url: 'https://amazon.example/n' })
    await add(milk.id, { store: 'Coles', price_aud: 2.5, unit_price: 0.5 })
    await add(milk.id, { store: 'Woolworths', price_aud: 2.2, unit_price: 0.4 })
    await add(eggs.id, { store: 'Coles', price_aud: 6.55, unit_price: 0.5 })
    await add(bread.id, { store: 'Woolworths', price_aud: 4.1, unit_price: 0.5 })

    const { body } = await call(db, 'GET', '/api/restock')
    expect(body.stockUpNow).toHaveLength(1)
    expect(body.stockUpNow[0]).toMatchObject({ name: 'nappies', reason: 'low_stock', approved_for_checkout: false })
    expect(body.stockUpNow[0].best_snapshot.product_url).toBe('https://amazon.example/n')

    const stores = Object.fromEntries(body.storeBaskets.map((b) => [b.store, b]))
    expect(Object.keys(stores).sort()).toEqual(['Coles', 'Unassigned', 'Woolworths'])
    expect(stores.Coles.items.map((i) => i.name).sort()).toEqual(['eggs', 'milk'])
    expect(stores.Coles.subtotalAud).toBe(9.05) // preferred store wins over the cheaper Woolworths price
    expect(stores.Woolworths).toMatchObject({ subtotalAud: 4.1 })
    expect(stores.Woolworths.items[0].name).toBe('bread')
    expect(stores.Unassigned).toMatchObject({ subtotalAud: 0 })
    void noStore
  })
})

describe('approve', () => {
  it('records approval only for queued items and never needs anything external', async () => {
    const item = await addItem(db, { stock_status: 'low' })
    const fine = await addItem(db, { name: 'fine' })
    expect((await call(db, 'POST', `/api/restock/${fine.id}/approve`, {})).status).toBe(409)
    expect((await call(db, 'POST', '/api/restock/nope/approve', {})).status).toBe(404)

    const res = await call(db, 'POST', `/api/restock/${item.id}/approve`, {})
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ approved_for_checkout: true, restocked: false })
    expect(res.body.note).toMatch(/nothing is ordered/i)
    const queue = await call(db, 'GET', '/api/restock')
    expect(queue.body.storeBaskets[0].items[0].approved_for_checkout).toBe(true)

    const undo = await call(db, 'POST', `/api/restock/${item.id}/approve`, { approved: false })
    expect(undo.body.approved_for_checkout).toBe(false)
  })

  it('marks restocked: plenty, timestamp, approval cleared, optional pack bump', async () => {
    const item = await addItem(db, { stock_status: 'out', pack_count: 0 })
    await call(db, 'POST', `/api/restock/${item.id}/approve`, {})
    const res = await call(db, 'POST', `/api/restock/${item.id}/approve`, { restocked: true, packDelta: 2 })
    expect(res.body.item).toMatchObject({ stock_status: 'plenty', pack_count: 2, approved_for_checkout: false })
    expect(res.body.item.last_restocked_at).toBeTruthy()
    const queue = await call(db, 'GET', '/api/restock')
    expect(queue.body.storeBaskets).toEqual([])
  })

  it('after restocked, only a newer price check can queue the item again (regression)', async () => {
    const item = await addItem(db, { target_unit_price: 0.4, stock_status: 'plenty' })
    const old = new Date(Date.now() - 3_600_000).toISOString()
    await call(db, 'POST', `/api/items/${item.id}/snapshots`, snap({ unit_price: 0.3, checked_at: old }))
    expect((await call(db, 'GET', '/api/restock')).body.storeBaskets[0].items).toHaveLength(1)

    await call(db, 'POST', `/api/restock/${item.id}/approve`, { restocked: true })
    expect((await call(db, 'GET', '/api/restock')).body.storeBaskets).toEqual([])
    const deals = await call(db, 'GET', '/api/deals')
    expect(deals.body.deals.find((d) => d.item_id === item.id).target_beaten).toBe(false)

    const fresh = new Date(Date.now() + 60_000).toISOString()
    await call(db, 'POST', `/api/items/${item.id}/snapshots`, snap({ store: 'Woolworths', unit_price: 0.35, checked_at: fresh }))
    const queue = await call(db, 'GET', '/api/restock')
    expect(queue.body.storeBaskets[0].items[0]).toMatchObject({ reason: 'target_price_hit' })
    expect(queue.body.storeBaskets[0].items[0].best_snapshot.store).toBe('Woolworths')
  })

  it('drops stale approval when an item leaves the queue', async () => {
    const item = await addItem(db, { stock_status: 'low' })
    await call(db, 'POST', `/api/restock/${item.id}/approve`, {})
    await call(db, 'PATCH', `/api/items/${item.id}`, { stock_status: 'plenty' })
    await call(db, 'GET', '/api/restock')
    await call(db, 'PATCH', `/api/items/${item.id}`, { stock_status: 'low' })
    const queue = await call(db, 'GET', '/api/restock')
    expect(queue.body.storeBaskets[0].items[0].approved_for_checkout).toBe(false)
  })
})

describe('demo links', () => {
  it('point at real store search pages, never example domains (regression)', async () => {
    await seedDemoIfNeeded(db, { HOME_STOCK_DEMO: 'true' })
    const rows = (await db.query('select distinct store, product_url from price_snapshots')).rows
    expect(rows.length).toBeGreaterThan(5)
    const hosts = {
      Coles: 'www.coles.com.au',
      Woolworths: 'www.woolworths.com.au',
      'Amazon AU': 'www.amazon.com.au',
      'Chemist Warehouse': 'www.chemistwarehouse.com.au',
      'Big W': 'www.bigw.com.au',
      eBay: 'www.ebay.com.au',
    }
    for (const row of rows) {
      expect(row.product_url).not.toMatch(/example\./)
      expect(new URL(row.product_url).host).toBe(hosts[row.store])
    }
  })
})

describe('delete', () => {
  it('removes an item and cascades its snapshots', async () => {
    const item = await addItem(db)
    await call(db, 'POST', `/api/items/${item.id}/snapshots`, snap())
    expect((await call(db, 'DELETE', `/api/items/${item.id}`)).status).toBe(200)
    expect((await call(db, 'DELETE', `/api/items/${item.id}`)).status).toBe(404)
    expect((await db.query('select count(*)::int as n from price_snapshots')).rows[0].n).toBe(0)
  })
})

describe('demo seed', () => {
  it('seeds all six categories once, flagged as demo, and never touches pantry_items', async () => {
    expect(await seedDemoIfNeeded(db, {})).toBeGreaterThan(10)
    const { body } = await call(db, 'GET', '/api/items')
    expect(body.demo).toBe(true)
    expect(new Set(body.items.map((i) => i.category))).toEqual(new Set(CATEGORIES))
    expect(body.items.every((i) => i.is_demo)).toBe(true)
    expect(body.items.some((i) => i.target_beaten)).toBe(true)
    expect(body.items.some((i) => !i.target_beaten && i.best_snapshot)).toBe(true)
    expect(body.items.some((i) => i.stock_status === 'low')).toBe(true)
    expect(body.items.some((i) => i.stock_status === 'out')).toBe(true)
    const stores = new Set((await db.query('select distinct store from price_snapshots')).rows.map((r) => r.store))
    for (const store of ['Coles', 'Woolworths', 'Amazon AU', 'Chemist Warehouse', 'Big W']) expect(stores.has(store)).toBe(true)

    expect(await seedDemoIfNeeded(db, {})).toBe(0)
    expect((await db.query('select count(*)::int as n from pantry_items')).rows[0].n).toBe(0)
  })

  it('does not seed when real items exist, unless HOME_STOCK_DEMO=true', async () => {
    await addItem(db)
    expect(await seedDemoIfNeeded(db, {})).toBe(0)
    expect(await seedDemoIfNeeded(db, { HOME_STOCK_DEMO: 'true' })).toBeGreaterThan(10)
    expect(await seedDemoIfNeeded(db, { HOME_STOCK_DEMO: 'true' })).toBe(0)
    expect((await call(db, 'GET', '/api/items')).body.items.some((i) => !i.is_demo)).toBe(true)
  })

  it('does not come back after everything is deleted', async () => {
    await seedDemoIfNeeded(db, {})
    await db.query('delete from items')
    expect(await seedDemoIfNeeded(db, {})).toBe(0)
    expect((await call(db, 'GET', '/api/items')).body.demo).toBe(false)
  })
})

describe('health', () => {
  it('answers ok', async () => {
    const res = await call(db, 'GET', '/api/health')
    expect(res).toMatchObject({ status: 200, body: { ok: true, service: 'home-stock' } })
    expect(url).toBeTruthy()
  })
})
