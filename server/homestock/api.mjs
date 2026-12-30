import { createHash, timingSafeEqual } from 'node:crypto'
import { json, readJson } from '../http.mjs'
import { requireViewer } from '../viewer.mjs'
import {
  HomeStockError,
  addSnapshot,
  approveRestock,
  createItem,
  crewPrices,
  crewStock,
  deleteItem,
  getDeals,
  getRestock,
  hasDemoItems,
  listItems,
  patchItem,
} from './service.mjs'

const digest = (value) => createHash('sha256').update(String(value)).digest()

/**
 * Crew auth. The caller must already be a signed-in viewer. HOME_STOCK_CREW_TOKEN
 * unset: accept that signed-in caller. Set: X-Crew-Token must be present and match, else 401.
 */
export function checkCrewToken(request, env = process.env) {
  const expected = env.HOME_STOCK_CREW_TOKEN?.trim()
  if (!expected) return null
  const given = request.headers.get('x-crew-token')
  if (given === null) return { code: 'crew_token_required', message: 'X-Crew-Token header is required' }
  if (!timingSafeEqual(digest(given), digest(expected))) {
    return { code: 'crew_token_invalid', message: 'X-Crew-Token does not match' }
  }
  return null
}

const ok = (body, status = 200) => json({ ok: true, ...body }, status)

function fail(error) {
  if (error instanceof HomeStockError) {
    return json({ ok: false, error: error.code, message: error.message, ...error.extra }, error.status)
  }
  throw error
}

async function body(request) {
  const parsed = await readJson(request)
  if (parsed.tooLarge) throw new HomeStockError(413, 'request_too_large', 'Request is too large')
  if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
    throw new HomeStockError(400, 'invalid_json', 'Body must be a JSON object')
  }
  return parsed.value
}

/**
 * Home Stock routes. Returns a Response, or null when the path is not one of
 * ours so the caller can fall through to the legacy pantry routes.
 * `legacyDelete(id)` is used by DELETE /api/items/:id when the id is not a Home
 * Stock item, so the old pantry UI keeps working.
 */
export async function handleHomeStockApi(request, db, { legacyDelete } = {}) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/$/, '') || '/'
  const method = request.method
  const match = (pattern) => path.match(pattern)

  const viewer = await requireViewer(request)
  if (viewer instanceof Response) return viewer

  try {
    if (path === '/api/health' && method === 'GET') {
      await db.query('select 1')
      return ok({ service: 'home-stock', time: new Date().toISOString() })
    }

    if (path === '/api/items' && method === 'GET') {
      return ok({ demo: await hasDemoItems(db), items: await listItems(db) })
    }
    if (path === '/api/items' && method === 'POST') {
      return ok({ item: await createItem(db, await body(request)) }, 201)
    }

    const snapshots = match(/^\/api\/items\/([^/]+)\/snapshots$/)
    if (snapshots && method === 'POST') {
      const result = await addSnapshot(db, decodeURIComponent(snapshots[1]), await body(request))
      return ok(result, 201)
    }

    const itemRoute = match(/^\/api\/items\/([^/]+)$/)
    if (itemRoute && itemRoute[1] !== 'replace') {
      const id = decodeURIComponent(itemRoute[1])
      if (method === 'PATCH') return ok({ item: await patchItem(db, id, await body(request)) })
      if (method === 'DELETE') {
        if (await deleteItem(db, id)) return ok({ deleted: true })
        if (legacyDelete) return legacyDelete(id)
        throw new HomeStockError(404, 'item_not_found', 'No such item')
      }
    }

    if (path === '/api/deals' && method === 'GET') {
      return ok({ demo: await hasDemoItems(db), deals: await getDeals(db) })
    }

    if (path === '/api/restock' && method === 'GET') {
      return ok({ demo: await hasDemoItems(db), ...(await getRestock(db)) })
    }
    const approve = match(/^\/api\/restock\/([^/]+)\/approve$/)
    if (approve && method === 'POST') {
      const parsed = await readJson(request)
      if (parsed.tooLarge) throw new HomeStockError(413, 'request_too_large', 'Request is too large')
      const approveBody = parsed.value && typeof parsed.value === 'object' ? parsed.value : {}
      return ok({
        ...(await approveRestock(db, decodeURIComponent(approve[1]), approveBody)),
        note: 'Recorded only. Nothing is ordered or paid for.',
      })
    }

    if ((path === '/api/crew/stock' || path === '/api/crew/prices') && method === 'POST') {
      const denied = checkCrewToken(request)
      if (denied) return json({ ok: false, error: denied.code, message: denied.message }, 401)
      const crewBody = await body(request)
      return ok(path === '/api/crew/stock' ? await crewStock(db, crewBody) : await crewPrices(db, crewBody))
    }
  } catch (error) {
    return fail(error)
  }
  return null
}
