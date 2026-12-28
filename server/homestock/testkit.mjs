import { openMemoryDatabase } from '../db.mjs'
import { applyMigrations } from '../db.mjs'
import { handleHomeStockApi } from './api.mjs'

export async function freshDb() {
  const db = await openMemoryDatabase()
  await applyMigrations(db)
  return db
}

export async function call(db, method, path, body, headers = {}) {
  const init = { method, headers: { 'Content-Type': 'application/json', ...headers } }
  if (body !== undefined) init.body = JSON.stringify(body)
  const response = await handleHomeStockApi(new Request(`http://test.local${path}`, init), db)
  if (!response) return { status: 404, body: null }
  return { status: response.status, body: await response.json() }
}

export const url = 'https://shop.example.com.au/p/1'

export async function addItem(db, overrides = {}) {
  const res = await call(db, 'POST', '/api/items', {
    name: 'Test nappies',
    category: 'Baby & Nappies',
    unit_label: '$/nappy',
    target_unit_price: 0.4,
    ...overrides,
  })
  return res.body.item
}

export const snap = (overrides = {}) => ({
  store: 'Coles',
  price_aud: 40,
  unit_price: 0.5,
  in_stock: true,
  product_url: url,
  ...overrides,
})
