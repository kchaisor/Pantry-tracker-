import { importSheetItems } from '../src/lib/hosted/importMap.ts'
import { resolveSheetGetUrl } from '../src/lib/hosted/sheetSource.ts'
import { normalizeItem } from '../src/lib/backup.ts'
import { applyMigrations, openDatabase } from './db.mjs'
import { json, readJson } from './http.mjs'
import { handleHomeStockApi } from './homestock/api.mjs'
import { seedDemoIfNeeded } from './homestock/seed.mjs'
import { requireViewer } from './viewer.mjs'

let databasePromise = null
let readyPromise = null
let homeStockPromise = null
let importSummary = { sourceCount: 0, importedCount: 0 }

async function database() {
  if (!databasePromise) {
    databasePromise = openDatabase().then(async (db) => {
      await applyMigrations(db)
      return db
    })
  }
  return databasePromise
}

// Tests hand in an in-memory database and skip the sheet import.
export async function useDatabaseForTests(db) {
  const { applyMigrations: migrate } = await import('./db.mjs')
  await migrate(db)
  databasePromise = Promise.resolve(db)
  readyPromise = Promise.resolve(importSummary)
  homeStockPromise = null
}

async function ensureHomeStockReady() {
  if (!homeStockPromise) {
    homeStockPromise = database()
      .then((db) => seedDemoIfNeeded(db))
      .catch((error) => {
        homeStockPromise = null
        throw error
      })
  }
  return homeStockPromise
}

function rowToItem(row) {
  const item = {
    id: String(row.id),
    name: String(row.name),
    brand: String(row.brand ?? ''),
    quantity: Number(row.quantity),
    unit: String(row.unit),
    category: String(row.category),
    expiryDate: row.expiry_date ? String(row.expiry_date) : null,
    notes: String(row.notes ?? ''),
    lowStockThreshold: row.low_stock_threshold == null ? null : Number(row.low_stock_threshold),
    barcode: String(row.barcode ?? ''),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    deleted: Boolean(row.deleted),
  }
  if (row.image_url) item.imageUrl = String(row.image_url)
  if (!item.deleted) delete item.deleted
  return item
}

async function upsertItem(db, item) {
  await db.query(
    `insert into pantry_items (
      id, name, quantity, unit, category, expiry_date, notes, low_stock_threshold,
      barcode, created_at, updated_at, deleted, brand, image_url
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14
    ) on conflict (id) do update set
      name = excluded.name,
      quantity = excluded.quantity,
      unit = excluded.unit,
      category = excluded.category,
      expiry_date = excluded.expiry_date,
      notes = excluded.notes,
      low_stock_threshold = excluded.low_stock_threshold,
      barcode = excluded.barcode,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      deleted = excluded.deleted,
      brand = excluded.brand,
      image_url = excluded.image_url`,
    [
      item.id,
      item.name,
      item.quantity,
      item.unit,
      item.category,
      item.expiryDate,
      item.notes,
      item.lowStockThreshold,
      item.barcode,
      item.createdAt,
      item.updatedAt,
      Boolean(item.deleted),
      item.brand ?? '',
      item.imageUrl ?? '',
    ],
  )
}

export async function ensureReady() {
  if (!readyPromise) readyPromise = seedIfEmpty().catch((error) => {
    readyPromise = null
    throw error
  })
  return readyPromise
}

async function seedIfEmpty() {
  const db = await database()
  const existing = await db.query('select source_count, imported_count from import_runs where id = 1')
  if (existing.rows.length > 0) {
    importSummary = {
      sourceCount: Number(existing.rows[0].source_count),
      importedCount: Number(existing.rows[0].imported_count),
    }
    return importSummary
  }
  const url = resolveSheetGetUrl(process.env.PANTRY_SHEET_GET_URL)
  const mapped = await importSheetItems(url)
  for (const item of mapped.items) {
    await db.query(
      `insert into pantry_items (
        id, name, quantity, unit, category, expiry_date, notes, low_stock_threshold,
        barcode, created_at, updated_at, deleted, brand, image_url
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      on conflict (id) do nothing`,
      [
        item.id,
        item.name,
        item.quantity,
        item.unit,
        item.category,
        item.expiryDate,
        item.notes,
        item.lowStockThreshold,
        item.barcode,
        item.createdAt,
        item.updatedAt,
        Boolean(item.deleted),
        item.brand ?? '',
        item.imageUrl ?? '',
      ],
    )
  }
  await db.query(
    `insert into import_runs (id, source_url, source_count, imported_count)
     values (1, $1, $2, $3)
     on conflict (id) do nothing`,
    [url, mapped.sourceCount, mapped.items.length],
  )
  importSummary = { sourceCount: mapped.sourceCount, importedCount: mapped.items.length }
  console.log(
    `pantry import: stored ${importSummary.importedCount} of ${importSummary.sourceCount} GET rows`,
  )
  return importSummary
}

async function listItems(db) {
  const result = await db.query(
    'select * from pantry_items order by updated_at desc',
  )
  return result.rows.map(rowToItem)
}

async function softDeletePantryItem(db, id) {
  const found = await db.query('select * from pantry_items where id = $1', [id])
  if (found.rows.length === 0) return json({ ok: true })
  const item = rowToItem(found.rows[0])
  item.deleted = true
  item.updatedAt = Date.now()
  await upsertItem(db, item)
  return json({ ok: true })
}

// The original pantry routes. They live at /api/pantry/items* and, for the
// calls that do not clash with Home Stock, also at their old /api/items paths.
async function handlePantryApi(request, db, path) {
  const method = request.method
  if (path === '/api/items' && method === 'GET') {
    return json({ ok: true, items: await listItems(db), import: importSummary })
  }

  if (path === '/api/items' && method === 'PUT') {
    const parsed = await readJson(request)
    if (parsed.tooLarge) return json({ ok: false, error: 'Request is too large' }, 413)
    const item = normalizeItem(parsed.value)
    if (!item) return json({ ok: false, error: 'Item needs a name' }, 400)
    await upsertItem(db, item)
    return json({ ok: true, item })
  }

  if (path === '/api/items/replace' && method === 'POST') {
    const parsed = await readJson(request)
    if (parsed.tooLarge) return json({ ok: false, error: 'Request is too large' }, 413)
    const rows = Array.isArray(parsed.value?.items) ? parsed.value.items : null
    if (!rows) return json({ ok: false, error: 'Replace body needs items' }, 400)
    const items = rows.map((row) => normalizeItem(row)).filter(Boolean)
    await db.query('begin')
    try {
      await db.query('delete from pantry_items')
      for (const item of items) await upsertItem(db, item)
      await db.query('commit')
    } catch (error) {
      await db.query('rollback')
      throw error
    }
    return json({ ok: true, items })
  }

  const itemMatch = path.match(/^\/api\/items\/([^/]+)$/)
  if (itemMatch && method === 'DELETE') return softDeletePantryItem(db, decodeURIComponent(itemMatch[1]))
  return null
}

export async function handleApi(request) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/$/, '') || '/'
  if (!path.startsWith('/api/')) return null

  const viewer = await requireViewer(request)
  if (viewer instanceof Response) return viewer

  try {
    // Old pantry UI: /api/pantry/items... is the same as the old /api/items...
    if (path.startsWith('/api/pantry/')) {
      await ensureReady()
      const legacyPath = path.replace('/api/pantry/items', '/api/items')
      const response = legacyPath.startsWith('/api/items') ? await handlePantryApi(request, await database(), legacyPath) : null
      return response ?? json({ ok: false, error: 'Not found' }, 404)
    }

    // Home Stock does not wait for the sheet import, so a failed import cannot take it down.
    const db = await database()
    await ensureHomeStockReady()
    const homeStock = await handleHomeStockApi(request, db, {
      legacyDelete: async (id) => {
        await ensureReady()
        return softDeletePantryItem(db, id)
      },
    })
    if (homeStock) return homeStock

    if (path === '/api/items' || path === '/api/items/replace') {
      await ensureReady()
      const response = await handlePantryApi(request, db, path)
      if (response) return response
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Database failed'
    return json({ ok: false, error: message }, 500)
  }

  return json({ ok: false, error: 'Not found' }, 404)
}
