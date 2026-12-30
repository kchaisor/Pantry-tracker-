import { beforeAll, describe, expect, it } from 'vitest'
import { handleApi, useDatabaseForTests } from './app.mjs'
import { openMemoryDatabase } from './db.mjs'

let db
const call = async (method, path, body) => {
  const init = { method, headers: { 'Content-Type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  const res = await handleApi(new Request(`http://test.local${path}`, init))
  return { status: res.status, body: await res.json() }
}
const pantryRow = { id: 'p1', name: 'Rice', quantity: 2, unit: 'kg', category: 'Pantry', createdAt: 1, updatedAt: 2 }

beforeAll(async () => {
  db = await openMemoryDatabase()
  await useDatabaseForTests(db)
  // Pretend the demo seed already ran so these tests see only their own rows.
  await db.query("insert into schema_migrations (name) values ('seed:home-stock-demo')")
})

describe('Home Stock and the old pantry routes side by side', () => {
  it('serves the old pantry table under /api/pantry/items and the old PUT/replace paths', async () => {
    expect((await call('PUT', '/api/pantry/items', pantryRow)).body.ok).toBe(true)
    const list = await call('GET', '/api/pantry/items')
    expect(list.body.items.map((i) => i.id)).toEqual(['p1'])

    expect((await call('PUT', '/api/items', { ...pantryRow, id: 'p2', name: 'Pasta' })).body.ok).toBe(true)
    const replaced = await call('POST', '/api/items/replace', { items: [pantryRow, { ...pantryRow, id: 'p2', name: 'Pasta' }] })
    expect(replaced.body.items).toHaveLength(2)
    expect((await call('GET', '/api/pantry/items')).body.items).toHaveLength(2)
  })

  it('serves Home Stock at GET/POST /api/items, untouched by pantry rows', async () => {
    const created = await call('POST', '/api/items', { name: 'Toothpaste', category: 'Bathroom' })
    expect(created.status).toBe(201)
    const list = await call('GET', '/api/items')
    expect(list.body.items.map((i) => i.name)).toEqual(['Toothpaste'])
    expect(list.body.demo).toBe(false)
  })

  it('DELETE /api/items/:id removes Home Stock items and falls back to soft-deleting pantry rows', async () => {
    const hs = (await call('GET', '/api/items')).body.items[0]
    expect((await call('DELETE', `/api/items/${hs.id}`)).body.deleted).toBe(true)
    expect((await call('DELETE', '/api/items/p1')).body.ok).toBe(true)
    const pantry = (await call('GET', '/api/pantry/items')).body.items
    expect(pantry.find((i) => i.id === 'p1').deleted).toBe(true)
    expect((await call('DELETE', '/api/pantry/items/p2')).body.ok).toBe(true)
  })

  it('returns 404 for unknown API paths and null for non-API paths', async () => {
    expect((await call('GET', '/api/nope')).status).toBe(404)
    expect(await handleApi(new Request('http://test.local/'))).toBeNull()
  })

  it('keeps the 1 MB body limit on the new endpoints', async () => {
    const big = { name: 'x'.repeat(1_048_577), category: 'Pantry' }
    const res = await call('POST', '/api/items', big)
    expect(res.status).toBe(413)
  })
})
