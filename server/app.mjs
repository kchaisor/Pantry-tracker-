import { importSheetItems } from '../src/lib/hosted/importMap.ts'
import { bodyExceedsLimit } from '../src/lib/hosted/requestLimit.ts'
import { resolveSheetGetUrl } from '../src/lib/hosted/sheetSource.ts'
import { normalizeItem } from '../src/lib/backup.ts'
import { applyMigrations, openDatabase } from './db.mjs'

let databasePromise = null
let readyPromise = null
let importSummary = { sourceCount: 0, importedCount: 0 }

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

async function database() {
  if (!databasePromise) {
    databasePromise = openDatabase().then(async (db) => {
      await applyMigrations(db)
      return db
    })
  }
  return databasePromise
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

export async function handleApi(request) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/$/, '') || '/'
  if (!path.startsWith('/api/')) return null

  try {
    await ensureReady()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Pantry database failed'
    return json({ ok: false, error: message }, 500)
  }

  const db = await database()

  if (path === '/api/items' && request.method === 'GET') {
    return json({ ok: true, items: await listItems(db), import: importSummary })
  }

  if (path === '/api/items' && request.method === 'PUT') {
    const parsed = await readJson(request)
    if (parsed.tooLarge) return json({ ok: false, error: 'Request is too large' }, 413)
    const body = parsed.value
    const item = normalizeItem(body)
    if (!item) return json({ ok: false, error: 'Item needs a name' }, 400)
    await upsertItem(db, item)
    return json({ ok: true, item })
  }

  if (path === '/api/items/replace' && request.method === 'POST') {
    const parsed = await readJson(request)
    if (parsed.tooLarge) return json({ ok: false, error: 'Request is too large' }, 413)
    const body = parsed.value
    const rows = Array.isArray(body?.items) ? body.items : null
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
  if (itemMatch && request.method === 'DELETE') {
    const id = decodeURIComponent(itemMatch[1])
    const found = await db.query('select * from pantry_items where id = $1', [id])
    if (found.rows.length === 0) return json({ ok: true })
    const item = rowToItem(found.rows[0])
    item.deleted = true
    item.updatedAt = Date.now()
    await upsertItem(db, item)
    return json({ ok: true })
  }

  return json({ ok: false, error: 'Not found' }, 404)
}

async function readJson(request) {
  const declared = Number(request.headers.get('content-length') || '')
  if (Number.isFinite(declared) && bodyExceedsLimit(declared)) return { tooLarge: true }
  try {
    const buffer = await request.arrayBuffer()
    if (bodyExceedsLimit(buffer.byteLength)) return { tooLarge: true }
    return { value: JSON.parse(new TextDecoder().decode(buffer)) }
  } catch {
    return { value: null }
  }
}
