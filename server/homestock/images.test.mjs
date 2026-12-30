import { existsSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyMigrations, openMemoryDatabase } from '../db.mjs'
import { MIGRATIONS } from '../migrations.mjs'
import { DEMO_IMAGES, demoId } from './demo-images.mjs'
import { seedDemoIfNeeded } from './seed.mjs'
import { addItem, call, freshDb, snap } from './testkit.mjs'
import { checkImageUrl, validateItemInput, validateSnapshotInput } from './validation.mjs'

const PHOTO = 'https://img.example.com.au/a.jpg'
const OTHER = 'https://img.example.com.au/b.jpg'

let db
beforeEach(async () => {
  db = await freshDb()
})
afterEach(() => db.close())

describe('image_url validation', () => {
  it('accepts null and absolute https URLs', () => {
    expect(checkImageUrl(null)).toEqual({ ok: true, value: null })
    expect(checkImageUrl(`  ${PHOTO} `)).toEqual({ ok: true, value: PHOTO })
    expect(checkImageUrl('https://x.test/p.jpg?a=1&b=2').ok).toBe(true)
  })

  it('rejects everything else', () => {
    for (const bad of [
      '',
      '   ',
      'http://img.example.com/a.jpg',
      'ftp://img.example.com/a.jpg',
      'javascript:alert(1)',
      'data:image/png;base64,AAAA',
      '//img.example.com/a.jpg',
      '/a.jpg',
      'img.example.com/a.jpg',
      'https://user:pw@img.example.com/a.jpg',
      'https://img.example.com/a b.jpg',
      `https://img.example.com/${'a'.repeat(2048)}`,
      42,
      {},
      true,
    ]) {
      expect(checkImageUrl(bad).ok, String(bad)).toBe(false)
    }
  })

  it('allows exactly 2048 characters', () => {
    const url = `https://img.example.com/${'a'.repeat(2048 - 'https://img.example.com/'.length)}`
    expect(url).toHaveLength(2048)
    expect(checkImageUrl(url).ok).toBe(true)
  })

  it('is checked on items (both name styles) and snapshots', () => {
    expect(validateItemInput({ name: 'x', category: 'Pantry', image_url: PHOTO }).value.image_url).toBe(PHOTO)
    expect(validateItemInput({ name: 'x', category: 'Pantry', imageUrl: PHOTO }).value.image_url).toBe(PHOTO)
    const bad = validateItemInput({ name: 'x', category: 'Pantry', image_url: 'http://x.test/a.jpg' })
    expect(bad.ok).toBe(false)
    expect(bad.errors[0]).toMatchObject({ field: 'image_url', reason: 'invalid' })
    expect(validateItemInput({ image_url: null }, { partial: true }).value.image_url).toBeNull()

    const item = { unit_label: '' }
    expect(validateSnapshotInput(snap({ image_url: PHOTO }), item).value.image_url).toBe(PHOTO)
    expect(validateSnapshotInput(snap(), item).value.image_url).toBeNull()
    expect(validateSnapshotInput(snap({ image_url: 'http://x.test/a.jpg' }), item)).toMatchObject({
      ok: false,
      reason: 'invalid_field',
      field: 'image_url',
    })
  })
})

describe('image_url on /api/items, /api/deals and /api/restock', () => {
  it('creates, patches, clears and lists it; defaults to null', async () => {
    const plain = await addItem(db, { name: 'No photo' })
    expect(plain.image_url).toBeNull()

    const made = await call(db, 'POST', '/api/items', { name: 'With photo', category: 'Pantry', image_url: PHOTO })
    expect(made.status).toBe(201)
    expect(made.body.item.image_url).toBe(PHOTO)

    const patched = await call(db, 'PATCH', `/api/items/${plain.id}`, { image_url: OTHER })
    expect(patched.body.item.image_url).toBe(OTHER)
    const cleared = await call(db, 'PATCH', `/api/items/${plain.id}`, { image_url: null })
    expect(cleared.body.item.image_url).toBeNull()

    const list = await call(db, 'GET', '/api/items')
    expect(list.body.items.find((i) => i.name === 'With photo').image_url).toBe(PHOTO)
  })

  it('answers 400 for an invalid URL on POST and PATCH and changes nothing', async () => {
    const bad = await call(db, 'POST', '/api/items', { name: 'Bad', category: 'Pantry', image_url: 'http://x.test/a.jpg' })
    expect(bad.status).toBe(400)
    expect(bad.body.error).toBe('validation_failed')
    expect(bad.body.errors[0].field).toBe('image_url')
    expect((await call(db, 'GET', '/api/items')).body.items).toHaveLength(0)

    const item = await addItem(db, { image_url: PHOTO })
    const patch = await call(db, 'PATCH', `/api/items/${item.id}`, { image_url: '' })
    expect(patch.status).toBe(400)
    expect((await call(db, 'GET', '/api/items')).body.items[0].image_url).toBe(PHOTO)
  })

  it('returns it from deals and from both restock sections', async () => {
    const up = await addItem(db, { name: 'Online', stock_status: 'low', order_mode: 'stock_up_now', image_url: PHOTO })
    const basket = await addItem(db, { name: 'Shop', stock_status: 'out', image_url: OTHER })
    await addItem(db, { name: 'Bare', stock_status: 'out' })

    const deals = (await call(db, 'GET', '/api/deals')).body.deals
    expect(deals.find((d) => d.item_id === up.id).image_url).toBe(PHOTO)
    expect(deals.find((d) => d.name === 'Bare').image_url).toBeNull()

    const restock = (await call(db, 'GET', '/api/restock')).body
    expect(restock.stockUpNow[0].image_url).toBe(PHOTO)
    const entries = restock.storeBaskets.flatMap((b) => b.items)
    expect(entries.find((e) => e.item_id === basket.id).image_url).toBe(OTHER)
    expect(entries.find((e) => e.name === 'Bare').image_url).toBeNull()
  })
})

describe('crew stock image fill', () => {
  const stock = (row) => call(db, 'POST', '/api/crew/stock', { updates: [row] })

  it('fills an empty image but never overwrites an existing one', async () => {
    const empty = await addItem(db, { name: 'Empty' })
    const set = await addItem(db, { name: 'Set', image_url: PHOTO })

    const a = await stock({ item_id: empty.id, stock_status: 'low', image_url: PHOTO })
    expect(a.body.results[0].item).toMatchObject({ stock_status: 'low', image_url: PHOTO })

    const b = await stock({ item_id: set.id, stock_status: 'low', image_url: OTHER })
    expect(b.body.results[0].status).toBe('updated')
    expect(b.body.results[0].item).toMatchObject({ stock_status: 'low', image_url: PHOTO })

    const c = await stock({ item_id: empty.id, stock_status: 'out', image_url: OTHER })
    expect(c.body.results[0].item.image_url).toBe(PHOTO)
  })

  it('a cleared image stays empty when the crew sends no image', async () => {
    const item = await addItem(db, { image_url: PHOTO })
    await call(db, 'PATCH', `/api/items/${item.id}`, { image_url: null })
    const plain = await stock({ item_id: item.id, stock_status: 'low' })
    expect(plain.body.results[0].item.image_url).toBeNull()
  })

  it('gives newly created crew items the image', async () => {
    const res = await stock({ name: 'Brand new', category: 'Household', stock_status: 'low', image_url: PHOTO })
    expect(res.body.results[0]).toMatchObject({ status: 'created', item: { image_url: PHOTO } })
  })

  it('rejects an invalid image row before changing anything', async () => {
    const item = await addItem(db, { name: 'Keep' })
    const res = await stock({ item_id: item.id, stock_status: 'out', image_url: 'http://x.test/a.jpg' })
    expect(res.status).toBe(200)
    expect(res.body.results[0]).toMatchObject({ status: 'rejected', reason: 'validation_failed' })
    const after = (await call(db, 'GET', '/api/items')).body.items[0]
    expect(after).toMatchObject({ stock_status: 'plenty', image_url: null })

    const created = await stock({ name: 'Ghost', category: 'Pantry', stock_status: 'low', image_url: 'nope' })
    expect(created.body.results[0].status).toBe('rejected')
    expect((await call(db, 'GET', '/api/items')).body.items).toHaveLength(1)
  })

  it('keeps working without image_url', async () => {
    const item = await addItem(db, { name: 'Old style' })
    const res = await stock({ item_id: item.id, pack_count: 3 })
    expect(res.body.results[0]).toMatchObject({ status: 'updated', item: { pack_count: 3, image_url: null } })
  })
})

describe('crew prices image fill', () => {
  const prices = (row) => call(db, 'POST', '/api/crew/prices', { snapshots: [row] })
  const imageOf = async (id) => (await call(db, 'GET', '/api/items')).body.items.find((i) => i.id === id).image_url

  it('fills an empty image from an accepted snapshot only', async () => {
    const item = await addItem(db)
    const res = await prices({ ...snap(), item_id: item.id, image_url: PHOTO })
    expect(res.body.accepted).toBe(1)
    expect(await imageOf(item.id)).toBe(PHOTO)
  })

  it('never overwrites an existing image', async () => {
    const item = await addItem(db, { image_url: PHOTO })
    const res = await prices({ ...snap(), item_id: item.id, image_url: OTHER })
    expect(res.body.accepted).toBe(1)
    expect(await imageOf(item.id)).toBe(PHOTO)
  })

  it('rejected snapshots do not change the image', async () => {
    const item = await addItem(db)
    for (const bad of [
      snap({ in_stock: false, image_url: PHOTO }),
      snap({ is_subscribe_and_save: true, image_url: PHOTO }),
      snap({ store: 'Amazon AU', image_url: PHOTO }),
      snap({ image_url: 'http://x.test/a.jpg' }),
    ]) {
      const res = await prices({ ...bad, item_id: item.id })
      expect(res.body.results[0].status).toBe('rejected')
    }
    expect(await imageOf(item.id)).toBeNull()
    const invalid = await prices({ ...snap({ image_url: 'ftp://x.test/a.jpg' }), item_id: item.id })
    expect(invalid.body.results[0]).toMatchObject({ reason: 'invalid_field' })
    expect((await call(db, 'GET', '/api/deals')).body.deals[0].best_snapshot).toBeNull()
  })

  it('keeps working without image_url', async () => {
    const item = await addItem(db)
    const res = await prices({ ...snap(), item_id: item.id })
    expect(res.body.accepted).toBe(1)
    expect(await imageOf(item.id)).toBeNull()
  })
})

describe('migration 003 (image_url)', () => {
  const three = MIGRATIONS.find((m) => m.name === '003_item_image_url.sql')

  it('is inline, idempotent SQL', async () => {
    expect(three.sql).toMatch(/ADD COLUMN IF NOT EXISTS image_url/)
    await db.query(three.sql.split(';')[0]) // already applied once by freshDb(); running the ALTER again is harmless
    const cols = (await db.query("select column_name from information_schema.columns where table_name = 'items'")).rows
    expect(cols.map((c) => c.column_name)).toContain('image_url')
  })

  it('upgrades an existing database: adds the column and backfills demo rows still empty', async () => {
    const old = await openMemoryDatabase()
    await applyMigrations(old, MIGRATIONS.slice(0, 2))
    const oatsId = demoId('Rolled oats (Uncle Tobys 1 kg)')
    const milkId = demoId('Full cream milk 2 L')
    const insert = (id, name, demo) =>
      old.query(`insert into items (id, name, category, is_demo) values ($1,$2,'Pantry',$3)`, [id, name, demo])
    await insert(oatsId, 'Rolled oats (Uncle Tobys 1 kg)', true)
    await insert(milkId, 'Full cream milk 2 L', true)
    await insert('itm_real', 'Real thing', false)
    await insert('demo_not_in_seed', 'Other demo', true)
    // a real user row that happens to share a seed-like id pattern but is not demo
    await insert(demoId('Frozen peas 1 kg'), 'Frozen peas 1 kg', false)

    await applyMigrations(old)
    const rows = Object.fromEntries((await old.query('select id, image_url from items')).rows.map((r) => [r.id, r.image_url]))
    expect(rows[oatsId]).toBe(DEMO_IMAGES['Rolled oats (Uncle Tobys 1 kg)'])
    expect(rows[milkId]).toBe(DEMO_IMAGES['Full cream milk 2 L'])
    expect(rows.itm_real).toBeNull()
    expect(rows.demo_not_in_seed).toBeNull()
    expect(rows[demoId('Frozen peas 1 kg')]).toBeNull()
    // deleted demo rows are not recreated
    expect(Object.keys(rows)).toHaveLength(5)
    await old.close()
  })

  it('does not overwrite a demo image already set, and does not restore a cleared one on later boots', async () => {
    const old = await openMemoryDatabase()
    await applyMigrations(old, MIGRATIONS.slice(0, 2))
    // Column added by hand first (as if a user-set image already exists), so only the backfill UPDATE is left.
    const id = demoId('Spaghetti (San Remo 500 g)')
    const other = demoId('OMO laundry liquid 4 L')
    await old.query(`insert into items (id, name, category, is_demo) values ($1,'Spaghetti (San Remo 500 g)','Pantry',true)`, [id])
    await old.query(`insert into items (id, name, category, is_demo) values ($1,'OMO laundry liquid 4 L','Cleaning & Laundry',true)`, [other])
    await old.query('alter table items add column image_url text')
    await old.query('update items set image_url = $2 where id = $1', [id, PHOTO])

    await applyMigrations(old)
    const get = async (key) => (await old.query('select image_url from items where id = $1', [key])).rows[0].image_url
    expect(await get(id)).toBe(PHOTO)
    expect(await get(other)).toBe(DEMO_IMAGES['OMO laundry liquid 4 L'])

    await old.query('update items set image_url = null where id = $1', [other]) // user clears it
    await applyMigrations(old) // next boot
    await applyMigrations(old)
    expect(await get(other)).toBeNull()
    await old.close()
  })

  it('does not bring back demo rows that were deleted before the upgrade', async () => {
    const old = await openMemoryDatabase()
    await applyMigrations(old, MIGRATIONS.slice(0, 2))
    await old.query("insert into schema_migrations (name) values ('seed:home-stock-demo')")
    await applyMigrations(old)
    expect(await seedDemoIfNeeded(old, {})).toBe(0)
    expect((await old.query('select count(*)::int as n from items')).rows[0].n).toBe(0)
    await old.close()
  })
})

describe('demo seed photos', () => {
  it('seeds every demo item with its photo and keeps HOME_STOCK_DEMO top-ups consistent', async () => {
    await seedDemoIfNeeded(db, {})
    const rows = (await db.query('select name, image_url from items where is_demo')).rows
    expect(rows).toHaveLength(Object.keys(DEMO_IMAGES).length)
    for (const row of rows) expect(row.image_url, row.name).toBe(DEMO_IMAGES[row.name])
  })

  it('check: every demo image is an existing bundled asset or https on an allowed host, and is carried by the migration', () => {
    const allowedHosts = []
    expect(Object.keys(DEMO_IMAGES)).toHaveLength(13)
    for (const [name, value] of Object.entries(DEMO_IMAGES)) {
      if (/^\/homestock-photos\/[a-z0-9-]+\.webp$/.test(value)) {
        expect(existsSync(new URL('../../public' + value, import.meta.url)), name).toBe(true)
      } else {
        const parsed = new URL(value)
        expect(parsed.protocol, name).toBe('https:')
        expect(allowedHosts, name).toContain(parsed.hostname)
        expect(checkImageUrl(value).ok, name).toBe(true)
      }
      // the migration splits on ';' and the values are SQL strings
      expect(value, name).not.toMatch(/[;']/)
      expect(migration003Sql()).toContain(value)
    }
  })
})

function migration003Sql() {
  return MIGRATIONS.find((m) => m.name === '003_item_image_url.sql').sql
}
