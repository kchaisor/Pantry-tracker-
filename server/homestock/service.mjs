import { randomUUID } from 'node:crypto'
import {
  canonicalStore,
  readPackDelta,
  validateItemInput,
  validateSnapshotInput,
} from './validation.mjs'

export class HomeStockError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

const iso = (value) => (value == null ? null : new Date(value).toISOString())
const num = (value) => (value == null ? null : Number(value))
const money = (value) => Math.round(value * 100) / 100

export function rowToItem(row) {
  return {
    id: String(row.id),
    name: String(row.name),
    category: String(row.category),
    stock_status: String(row.stock_status),
    pack_count: row.pack_count == null ? null : Number(row.pack_count),
    preferred_brand_size: String(row.preferred_brand_size ?? ''),
    target_unit_price: num(row.target_unit_price),
    unit_label: String(row.unit_label ?? ''),
    image_url: row.image_url == null ? null : String(row.image_url),
    order_mode: String(row.order_mode),
    preferred_stores: Array.isArray(row.preferred_stores) ? row.preferred_stores.map(String) : [],
    last_restocked_at: iso(row.last_restocked_at),
    approved_for_checkout: Boolean(row.approved_for_checkout),
    is_demo: Boolean(row.is_demo),
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
  }
}

export function rowToSnapshot(row) {
  return {
    id: Number(row.id),
    item_id: String(row.item_id),
    store: String(row.store),
    price_aud: Number(row.price_aud),
    unit_price: Number(row.unit_price),
    unit_label: String(row.unit_label ?? ''),
    in_stock: Boolean(row.in_stock),
    seller_name: row.seller_name == null ? null : String(row.seller_name),
    is_subscribe_and_save: Boolean(row.is_subscribe_and_save),
    product_url: String(row.product_url),
    checked_at: iso(row.checked_at),
  }
}

const ITEM_COLUMNS = [
  'name',
  'category',
  'stock_status',
  'pack_count',
  'preferred_brand_size',
  'target_unit_price',
  'unit_label',
  'order_mode',
  'preferred_stores',
  'image_url',
]

// ---------- items ----------

async function selectItems(db) {
  const result = await db.query('select * from items order by lower(name)')
  return result.rows.map(rowToItem)
}

export async function getItem(db, id) {
  const result = await db.query('select * from items where id = $1', [id])
  return result.rows[0] ? rowToItem(result.rows[0]) : null
}

async function findItemByName(db, name) {
  const result = await db.query('select * from items where lower(name) = lower($1)', [name.trim()])
  return result.rows[0] ? rowToItem(result.rows[0]) : null
}

export async function hasDemoItems(db) {
  const result = await db.query('select 1 from items where is_demo limit 1')
  return result.rows.length > 0
}

export async function listItems(db) {
  const [items, best] = await Promise.all([selectItems(db), loadBestSnapshots(db)])
  return items.map((item) => withDeal(item, best.get(item.id)))
}

export async function createItem(db, body) {
  const checked = validateItemInput(body)
  if (!checked.ok) throw new HomeStockError(400, 'validation_failed', 'Item is not valid', { errors: checked.errors })
  const value = checked.value
  if (await findItemByName(db, value.name)) {
    throw new HomeStockError(409, 'duplicate_name', `An item named "${value.name}" already exists`)
  }
  return insertItem(db, value)
}

export async function insertItem(db, value, { id = `itm_${randomUUID()}`, isDemo = false } = {}) {
  const result = await db.query(
    `insert into items (id, name, category, stock_status, pack_count, preferred_brand_size,
       target_unit_price, unit_label, order_mode, preferred_stores, is_demo, image_url)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     on conflict do nothing
     returning *`,
    [
      id,
      value.name,
      value.category,
      value.stock_status ?? 'plenty',
      value.pack_count ?? null,
      value.preferred_brand_size ?? '',
      value.target_unit_price ?? null,
      value.unit_label ?? '',
      value.order_mode ?? 'store_basket',
      value.preferred_stores ?? [],
      isDemo,
      value.image_url ?? null,
    ],
  )
  return result.rows[0] ? rowToItem(result.rows[0]) : null
}

export async function patchItem(db, id, body) {
  const checked = validateItemInput(body, { partial: true })
  if (!checked.ok) throw new HomeStockError(400, 'validation_failed', 'Item is not valid', { errors: checked.errors })
  const { delta, error } = readPackDelta(body)
  if (error) throw new HomeStockError(400, 'validation_failed', 'Item is not valid', { errors: [error] })
  if (delta !== undefined && checked.value.pack_count !== undefined) {
    throw new HomeStockError(400, 'validation_failed', 'Send pack_count or packDelta, not both', {
      errors: [{ field: 'packDelta', reason: 'conflict', message: 'pack_count and packDelta are mutually exclusive' }],
    })
  }
  const existing = await getItem(db, id)
  if (!existing) throw new HomeStockError(404, 'item_not_found', 'No such item')
  if (checked.value.name && checked.value.name.toLowerCase() !== existing.name.toLowerCase()) {
    if (await findItemByName(db, checked.value.name)) {
      throw new HomeStockError(409, 'duplicate_name', `An item named "${checked.value.name}" already exists`)
    }
  }
  const updated = await updateItem(db, id, checked.value, delta)
  if (!updated) throw new HomeStockError(400, 'no_changes', 'Nothing to change')
  return updated
}

async function updateItem(db, id, fields, packDelta) {
  const sets = []
  const params = [id]
  for (const column of ITEM_COLUMNS) {
    if (fields[column] === undefined) continue
    params.push(fields[column])
    sets.push(`${column} = $${params.length}`)
  }
  if (packDelta !== undefined) {
    params.push(packDelta)
    // One statement, so concurrent taps cannot lose an update. Never below 0.
    sets.push(`pack_count = greatest(0, coalesce(pack_count, 0) + $${params.length}::int)`)
  }
  if (sets.length === 0) return null
  sets.push('updated_at = now()')
  const result = await db.query(`update items set ${sets.join(', ')} where id = $1 returning *`, params)
  return result.rows[0] ? rowToItem(result.rows[0]) : null
}

export async function deleteItem(db, id) {
  const result = await db.query('delete from items where id = $1 returning id', [id])
  return result.rows.length > 0
}

// ---------- snapshots and deals ----------

// Latest snapshot per item and store, so an old cheap price at a store that
// has since raised it does not stay "best" forever.
async function loadLatestPerStore(db) {
  const result = await db.query(
    `select distinct on (item_id, lower(store)) *
     from price_snapshots
     order by item_id, lower(store), checked_at desc, id desc`,
  )
  const map = new Map()
  for (const row of result.rows) {
    const snapshot = rowToSnapshot(row)
    const entry = map.get(snapshot.item_id) ?? []
    entry.push(snapshot)
    map.set(snapshot.item_id, entry)
  }
  return map
}

function pickBest(snapshots) {
  let best = null
  for (const snapshot of snapshots) {
    if (
      !best ||
      snapshot.unit_price < best.unit_price ||
      (snapshot.unit_price === best.unit_price && snapshot.checked_at > best.checked_at)
    ) {
      best = snapshot
    }
  }
  return best
}

// Map item_id -> { best, stores: Map(lowercase store -> latest snapshot) }
async function loadBestSnapshots(db) {
  const latest = await loadLatestPerStore(db)
  const map = new Map()
  for (const [itemId, snapshots] of latest) {
    map.set(itemId, {
      best: pickBest(snapshots),
      stores: new Map(snapshots.map((s) => [canonicalStore(s.store).toLowerCase(), s])),
    })
  }
  return map
}

// After "restocked", only prices checked later can count as a target hit, so
// the item leaves the queue until a newer check beats the target again.
function freshSnapshots(item, entry) {
  const snapshots = entry ? [...entry.stores.values()] : []
  if (!item.last_restocked_at) return snapshots
  const cutoff = Date.parse(item.last_restocked_at)
  return snapshots.filter((s) => Date.parse(s.checked_at) > cutoff)
}

// The cheapest fresh snapshot when it is at or under the target, else null.
export function targetHit(item, entry) {
  if (item.target_unit_price == null) return null
  const best = pickBest(freshSnapshots(item, entry))
  return best && best.unit_price <= item.target_unit_price ? best : null
}

function withDeal(item, entry) {
  const best = entry?.best ?? null
  return { ...item, best_snapshot: best, target_beaten: targetHit(item, entry) !== null }
}

export async function addSnapshot(db, itemId, raw) {
  const item = await getItem(db, itemId)
  if (!item) throw new HomeStockError(404, 'item_not_found', 'No such item')
  const before = withDeal(item, (await loadBestSnapshots(db)).get(itemId))
  const result = await insertValidSnapshot(db, item, raw)
  if (!result.ok) {
    throw new HomeStockError(400, 'snapshot_rejected', result.message, {
      reason: result.reason,
      reasons: result.reasons,
      field: result.field,
    })
  }
  const after = withDeal(item, (await loadBestSnapshots(db)).get(itemId))
  return { snapshot: result.snapshot, deal_flag: !before.target_beaten && after.target_beaten ? dealFlag(after) : null }
}

async function insertValidSnapshot(db, item, raw) {
  const checked = validateSnapshotInput(raw, item)
  if (!checked.ok) return checked
  const v = checked.value
  // One statement: the snapshot insert and the photo fill succeed together. The fill
  // only happens while the item has no photo, so a set photo is never overwritten.
  const inserted = await db.query(
    `with snap as (
       insert into price_snapshots (item_id, store, price_aud, unit_price, unit_label, in_stock,
         seller_name, is_subscribe_and_save, product_url, checked_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *
     ), fill as (
       update items set image_url = $11::text, updated_at = now()
       where id = $1 and image_url is null and $11::text is not null
     )
     select * from snap`,
    [item.id, v.store, v.price_aud, v.unit_price, v.unit_label, v.in_stock, v.seller_name, v.is_subscribe_and_save, v.product_url, v.checked_at, v.image_url],
  )
  return { ok: true, snapshot: rowToSnapshot(inserted.rows[0]) }
}

function dealFlag(entry) {
  return {
    item_id: entry.id,
    name: entry.name,
    store: entry.best_snapshot.store,
    unit_price: entry.best_snapshot.unit_price,
    unit_label: entry.best_snapshot.unit_label,
    target_unit_price: entry.target_unit_price,
    product_url: entry.best_snapshot.product_url,
  }
}

export async function getDeals(db) {
  const items = await listItems(db)
  const gap = (item) =>
    item.target_unit_price > 0
      ? (item.best_snapshot.unit_price - item.target_unit_price) / item.target_unit_price
      : item.best_snapshot.unit_price - item.target_unit_price
  const rank = (item) => (item.target_beaten ? 0 : item.best_snapshot ? 1 : 2)
  return items
    .map((item) => ({
      item_id: item.id,
      name: item.name,
      category: item.category,
      image_url: item.image_url,
      stock_status: item.stock_status,
      unit_label: item.unit_label,
      target_unit_price: item.target_unit_price,
      best_snapshot: item.best_snapshot,
      target_beaten: item.target_beaten,
      // Negative means under target (a good deal), as a fraction of the target.
      gap_to_target: item.best_snapshot && item.target_unit_price != null ? gap(item) : null,
    }))
    .sort((a, b) => {
      const byRank = rank(a) - rank(b)
      if (byRank !== 0) return byRank
      if (a.gap_to_target != null && b.gap_to_target != null && a.gap_to_target !== b.gap_to_target) {
        return a.gap_to_target - b.gap_to_target
      }
      return a.name.localeCompare(b.name)
    })
}

// ---------- restock queue ----------

// The queue is computed on every read, so it always reflects current data.
// An item is in it when stock is low/out OR its best latest price is at or
// under its target. Nothing here buys anything.
export async function getRestockQueue(db) {
  const [items, best] = await Promise.all([selectItems(db), loadBestSnapshots(db)])
  const queue = []
  for (const item of items) {
    const entry = best.get(item.id)
    const hitSnapshot = targetHit(item, entry)
    const hit = hitSnapshot !== null
    const stockNeed = item.stock_status !== 'plenty'
    if (!stockNeed && !hit) continue
    const reason = stockNeed && hit ? 'both' : hit ? 'target_price_hit' : item.stock_status === 'out' ? 'out_of_stock' : 'low_stock'
    queue.push({ item, entry, reason, hitSnapshot })
  }
  // Approval only means something while an item is queued; clear stale flags.
  const queuedIds = queue.map((q) => q.item.id)
  await db.query(
    'update items set approved_for_checkout = false, approved_at = null where approved_for_checkout and not (id = any($1::text[]))',
    [queuedIds],
  )
  return queue.map(({ item, entry, reason, hitSnapshot }) => ({
    item_id: item.id,
    name: item.name,
    category: item.category,
    image_url: item.image_url,
    reason,
    stock_status: item.stock_status,
    pack_count: item.pack_count,
    unit_label: item.unit_label,
    target_unit_price: item.target_unit_price,
    order_mode: item.order_mode,
    preferred_stores: item.preferred_stores,
    best_snapshot: hitSnapshot ?? entry?.best ?? null,
    approved_for_checkout: item.approved_for_checkout,
    _stores: entry?.stores ?? new Map(),
  }))
}

function stripPrivate(entry) {
  const { _stores, ...rest } = entry
  return rest
}

// Basket store: the cheapest preferred store that has a price, else the first
// preferred store (price unknown), else the store of the best snapshot.
function basketPlacement(entry) {
  const preferred = entry.preferred_stores
  if (preferred.length > 0) {
    const priced = preferred.map((s) => entry._stores.get(s.toLowerCase())).filter(Boolean)
    const cheapest = pickBest(priced)
    if (cheapest) return { store: cheapest.store, price: cheapest.price_aud }
    return { store: preferred[0], price: null }
  }
  if (entry.best_snapshot) return { store: entry.best_snapshot.store, price: entry.best_snapshot.price_aud }
  return { store: 'Unassigned', price: null }
}

export async function getRestock(db) {
  const queue = await getRestockQueue(db)
  const stockUpNow = queue.filter((q) => q.order_mode === 'stock_up_now').map(stripPrivate)
  const groups = new Map()
  for (const entry of queue.filter((q) => q.order_mode === 'store_basket')) {
    const { store, price } = basketPlacement(entry)
    const group = groups.get(store) ?? { store, items: [], subtotalAud: 0 }
    group.items.push({ ...stripPrivate(entry), basket_price_aud: price })
    if (price != null) group.subtotalAud = money(group.subtotalAud + price)
    groups.set(store, group)
  }
  const storeBaskets = [...groups.values()].sort((a, b) => a.store.localeCompare(b.store))
  return { stockUpNow, storeBaskets }
}

// Records a decision only. It never contacts a store or buys anything.
export async function approveRestock(db, itemId, body = {}) {
  const item = await getItem(db, itemId)
  if (!item) throw new HomeStockError(404, 'item_not_found', 'No such item')
  const restocked = body.restocked === true
  if (body.restocked !== undefined && typeof body.restocked !== 'boolean') {
    throw new HomeStockError(400, 'validation_failed', 'restocked must be true or false')
  }
  if (body.approved !== undefined && typeof body.approved !== 'boolean') {
    throw new HomeStockError(400, 'validation_failed', 'approved must be true or false')
  }
  const { delta, error } = readPackDelta(body)
  if (error) throw new HomeStockError(400, 'validation_failed', 'packDelta must be a whole number')

  if (restocked) {
    const result = await db.query(
      `update items set stock_status = 'plenty', last_restocked_at = now(), approved_for_checkout = false,
         approved_at = null, pack_count = case when $2::int is null then pack_count else greatest(0, coalesce(pack_count, 0) + $2::int) end,
         updated_at = now()
       where id = $1 returning *`,
      [itemId, delta ?? null],
    )
    return { item: rowToItem(result.rows[0]), approved_for_checkout: false, restocked: true }
  }
  const queue = await getRestockQueue(db)
  if (!queue.some((q) => q.item_id === itemId)) {
    throw new HomeStockError(409, 'not_in_restock_queue', 'This item is not in the restock queue')
  }
  const approved = body.approved ?? true
  const result = await db.query(
    `update items set approved_for_checkout = $2, approved_at = case when $2 then now() else null end, updated_at = now()
     where id = $1 returning *`,
    [itemId, approved],
  )
  return { item: rowToItem(result.rows[0]), approved_for_checkout: approved, restocked: false }
}

// ---------- crew batches ----------

const MAX_BATCH = 500

function batchRows(body, key) {
  const rows = body?.[key]
  if (!Array.isArray(rows)) throw new HomeStockError(400, 'validation_failed', `Body needs a "${key}" array`)
  if (rows.length > MAX_BATCH) throw new HomeStockError(413, 'batch_too_large', `At most ${MAX_BATCH} ${key} per request`)
  return rows
}

async function resolveItem(db, row) {
  if (typeof row.item_id === 'string' && row.item_id) return getItem(db, row.item_id)
  if (typeof row.name === 'string' && row.name.trim()) return findItemByName(db, row.name)
  return null
}

const hasIdentifier = (row) =>
  (typeof row.item_id === 'string' && row.item_id !== '') || (typeof row.name === 'string' && row.name.trim() !== '')

// Unknown items are created only when the row gives a name and a valid category;
// otherwise the row is reported as unknown_item and nothing is created.
export async function crewStock(db, body) {
  const updates = batchRows(body, 'updates')
  const results = []
  for (const [index, row] of updates.entries()) {
    results.push({ index, ...(await applyStockRow(db, row)) })
  }
  const count = (status) => results.filter((r) => r.status === status).length
  return { updated: count('updated'), created: count('created'), rejected: count('rejected'), results }
}

// Atomic fill-only-when-empty: the condition lives in the UPDATE, not in a prior read.
async function fillImage(db, id, imageUrl) {
  await db.query('update items set image_url = $2, updated_at = now() where id = $1 and image_url is null', [id, imageUrl])
}

async function applyStockRow(db, row) {
  const rejected = (reason, message, errors) => ({ status: 'rejected', reason, message, ...(errors ? { errors } : {}) })
  if (!row || typeof row !== 'object' || Array.isArray(row)) return rejected('invalid_row', 'Row must be an object')
  if (!hasIdentifier(row)) return rejected('missing_identifier', 'Row needs item_id or name')

  const fields = {}
  for (const key of ['stock_status', 'pack_count', 'category', 'image_url']) if (row[key] !== undefined) fields[key] = row[key]
  if (row.stock_status === undefined && row.pack_count === undefined) {
    return rejected('nothing_to_update', 'Row needs stock_status or pack_count')
  }
  const checked = validateItemInput(fields, { partial: true })
  if (!checked.ok) return rejected('validation_failed', 'Row is not valid', checked.errors)

  // The photo is only ever filled in, never overwritten, so it stays out of the plain update.
  const { image_url: imageUrl, ...plain } = checked.value
  const existing = await resolveItem(db, row)
  if (existing) {
    const updated = await updateItem(db, existing.id, plain)
    if (imageUrl) await fillImage(db, existing.id, imageUrl)
    return { status: 'updated', item: (await getItem(db, existing.id)) ?? updated }
  }
  if (typeof row.item_id === 'string' && row.item_id) {
    return rejected('unknown_item', `No item with id ${row.item_id}`)
  }
  if (checked.value.category === undefined) {
    return rejected('unknown_item', `No item named "${row.name}". Send a category to create it.`)
  }
  const created = validateItemInput({ ...fields, name: row.name })
  if (!created.ok) return rejected('validation_failed', 'Row is not valid', created.errors)
  const item = await insertItem(db, created.value)
  return item ? { status: 'created', item } : rejected('duplicate_name', 'Item was created by another request')
}

export async function crewPrices(db, body) {
  const snapshots = batchRows(body, 'snapshots')
  const items = await selectItems(db)
  const byId = new Map(items.map((item) => [item.id, item]))
  const byName = new Map(items.map((item) => [item.name.toLowerCase(), item]))
  const before = await loadBestSnapshots(db)
  const touched = new Set()
  const results = []

  for (const [index, row] of snapshots.entries()) {
    const reject = (reason, message, extra = {}) => results.push({ index, status: 'rejected', reason, reasons: [reason], message, ...extra })
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      reject('invalid_field', 'Snapshot must be a JSON object')
      continue
    }
    const itemId = row.item_id ?? row.itemId
    const item =
      typeof itemId === 'string' && itemId
        ? byId.get(itemId)
        : typeof row.name === 'string' && row.name.trim()
          ? byName.get(row.name.trim().toLowerCase())
          : undefined
    if (!item) {
      reject('unknown_item', 'No matching item (send item_id or an exact item name)')
      continue
    }
    const result = await insertValidSnapshot(db, item, row)
    if (!result.ok) {
      reject(result.reason, result.message, { reasons: result.reasons, item_id: item.id })
      continue
    }
    touched.add(item.id)
    results.push({ index, status: 'accepted', item_id: item.id, snapshot_id: result.snapshot.id })
  }

  const after = await loadBestSnapshots(db)
  const dealFlags = []
  for (const id of touched) {
    const item = byId.get(id)
    const was = targetHit(item, before.get(id)) !== null
    const now = withDeal(item, after.get(id))
    if (!was && now.target_beaten) dealFlags.push(dealFlag(now))
  }
  const accepted = results.filter((r) => r.status === 'accepted').length
  return { accepted, rejected: results.length - accepted, results, deal_flags: dealFlags }
}
