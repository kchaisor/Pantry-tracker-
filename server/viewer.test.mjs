import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { handleApi, useDatabaseForTests } from './app.mjs'
import { openMemoryDatabase } from './db.mjs'

const saved = {
  CURSOR_APP_ID: process.env.CURSOR_APP_ID,
  VERCEL: process.env.VERCEL,
}

beforeAll(async () => {
  const db = await openMemoryDatabase()
  await useDatabaseForTests(db)
  await db.query("insert into schema_migrations (name) values ('seed:home-stock-demo')")
})

afterEach(() => {
  if (saved.CURSOR_APP_ID === undefined) delete process.env.CURSOR_APP_ID
  else process.env.CURSOR_APP_ID = saved.CURSOR_APP_ID
  if (saved.VERCEL === undefined) delete process.env.VERCEL
  else process.env.VERCEL = saved.VERCEL
})

describe('signed-in viewer', () => {
  it('lets the local simulated viewer read stock', async () => {
    delete process.env.CURSOR_APP_ID
    delete process.env.VERCEL
    const res = await handleApi(new Request('http://test.local/api/items'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(true)
  })

  it('refuses stock reads and writes when the published host has no viewer', async () => {
    process.env.CURSOR_APP_ID = 'app_test'
    delete process.env.VERCEL
    const read = await handleApi(new Request('http://test.local/api/items'))
    expect(read.status).toBe(401)
    const write = await handleApi(
      new Request('http://test.local/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Milk', category: 'Fridge & Freezer' }),
      }),
    )
    expect(write.status).toBe(401)
    const crew = await handleApi(
      new Request('http://test.local/api/crew/stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates: [] }),
      }),
    )
    expect(crew.status).toBe(401)
    const pantry = await handleApi(new Request('http://test.local/api/pantry/items'))
    expect(pantry.status).toBe(401)
  })
})
