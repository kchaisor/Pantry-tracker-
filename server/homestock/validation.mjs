// Pure validation for Home Stock. No database access, so it is cheap to test.

export const CATEGORIES = [
  'Pantry',
  'Fridge & Freezer',
  'Bathroom',
  'Baby & Nappies',
  'Cleaning & Laundry',
  'Household',
]
export const STOCK_STATUSES = ['plenty', 'low', 'out']
export const ORDER_MODES = ['stock_up_now', 'store_basket']

const KNOWN_STORES = new Map([
  ['coles', 'Coles'],
  ['woolworths', 'Woolworths'],
  ['woolies', 'Woolworths'],
  ['amazon', 'Amazon AU'],
  ['amazon au', 'Amazon AU'],
  ['amazon.com.au', 'Amazon AU'],
  ['chemist warehouse', 'Chemist Warehouse'],
  ['big w', 'Big W'],
  ['bigw', 'Big W'],
  ['ebay', 'eBay'],
  ['ebay au', 'eBay'],
  ['ebay.com.au', 'eBay'],
  ['aldi', 'ALDI'],
  ['kmart', 'Kmart'],
  ['target', 'Target'],
])

export function canonicalStore(name) {
  const trimmed = String(name).trim().replace(/\s+/g, ' ')
  return KNOWN_STORES.get(trimmed.toLowerCase()) ?? trimmed
}

// Marketplaces let third parties sell under the store's name, so a snapshot
// there is only trusted when it names the seller.
export function isMarketplaceStore(store) {
  return /\b(amazon|ebay)\b/i.test(store)
}

const UNKNOWN_SELLER =
  /^(unknown|unknown seller|unnamed|unnamed seller|anonymous|n\/?a|none|null|undefined|nil|tbc|various|other|seller|marketplace|marketplace seller|third[- ]?party|third[- ]?party seller|3rd[- ]?party|3rd[- ]?party seller|[-?.]+)$/i

// Returns null when the seller is acceptable, otherwise a human message.
//  - Marketplace store (Amazon AU, eBay): a real seller name is required.
//  - Any other store: seller_name may be omitted or null, but if it is given it
//    must not be blank or a placeholder like "unknown" or "third party".
export function sellerProblem(store, sellerName) {
  const given = sellerName !== undefined && sellerName !== null
  if (!given) {
    return isMarketplaceStore(store) ? `${store} snapshots must name the seller` : null
  }
  if (typeof sellerName !== 'string') return 'seller_name must be text'
  const trimmed = sellerName.trim()
  if (trimmed === '' || UNKNOWN_SELLER.test(trimmed)) return 'seller_name is blank or unnamed'
  return null
}

const SUBSCRIBE_URL =
  /subscribe[-_ +%20]*(and|&|%26)?[-_ +%20]*save|snsdetail|autoship|[?&/_=]sns(?:[=_/&-]|$)/i

export function looksLikeSubscribeAndSave(url) {
  return SUBSCRIBE_URL.test(String(url ?? ''))
}

function pick(body, ...names) {
  for (const name of names) if (body[name] !== undefined) return body[name]
  return undefined
}

function fail(errors, field, reason, message) {
  errors.push({ field, reason, message })
}

function textField(errors, field, value, { required = false, max = 200 } = {}) {
  if (value === undefined) {
    if (required) fail(errors, field, 'required', `${field} is required`)
    return undefined
  }
  if (typeof value !== 'string') {
    fail(errors, field, 'invalid', `${field} must be text`)
    return undefined
  }
  const trimmed = value.trim()
  if (required && trimmed === '') fail(errors, field, 'required', `${field} is required`)
  if (trimmed.length > max) fail(errors, field, 'too_long', `${field} is longer than ${max} characters`)
  return trimmed
}

export const MAX_IMAGE_URL_LENGTH = 2048

/**
 * Item photo: null, or an absolute https URL of at most 2048 characters (no
 * spaces, no embedded credentials). Returns { ok, value } or { ok:false, message }.
 * Blank text is rejected, so clearing a photo is an explicit null.
 */
export function checkImageUrl(value) {
  if (value === null) return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false, message: 'image_url must be an https URL or null' }
  const text = value.trim()
  if (text.length > MAX_IMAGE_URL_LENGTH) {
    return { ok: false, message: `image_url is longer than ${MAX_IMAGE_URL_LENGTH} characters` }
  }
  let parsed
  try {
    parsed = new URL(text)
  } catch {
    return { ok: false, message: 'image_url must be an absolute https URL' }
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname || /\s/.test(text) || parsed.username || parsed.password) {
    return { ok: false, message: 'image_url must be an absolute https URL' }
  }
  return { ok: true, value: text }
}

function nonNegativeNumber(errors, field, value, { nullable = false } = {}) {
  if (value === null && nullable) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    fail(errors, field, 'invalid', `${field} must be a number of 0 or more${nullable ? ' or null' : ''}`)
    return undefined
  }
  return value
}

/**
 * Validates an item body. `partial` (PATCH) only checks fields that are present.
 * Accepts snake_case and camelCase names. Returns { ok, value } or { ok:false, errors }.
 */
export function validateItemInput(body, { partial = false } = {}) {
  const errors = []
  const value = {}
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errors: [{ field: 'body', reason: 'invalid', message: 'Body must be a JSON object' }] }
  }

  const name = textField(errors, 'name', body.name, { required: !partial })
  if (name !== undefined) value.name = name

  const category = pick(body, 'category')
  if (category !== undefined || !partial) {
    if (!CATEGORIES.includes(category)) {
      fail(errors, 'category', 'invalid', `category must be one of: ${CATEGORIES.join(', ')}`)
    } else value.category = category
  }

  const status = pick(body, 'stock_status', 'stockStatus')
  if (status !== undefined) {
    if (!STOCK_STATUSES.includes(status)) {
      fail(errors, 'stock_status', 'invalid', `stock_status must be one of: ${STOCK_STATUSES.join(', ')}`)
    } else value.stock_status = status
  }

  const packs = pick(body, 'pack_count', 'packCount')
  if (packs !== undefined) {
    if (packs === null || (Number.isInteger(packs) && packs >= 0)) value.pack_count = packs
    else fail(errors, 'pack_count', 'invalid', 'pack_count must be a whole number of 0 or more, or null')
  }

  const brand = textField(errors, 'preferred_brand_size', pick(body, 'preferred_brand_size', 'preferredBrandSize'))
  if (brand !== undefined) value.preferred_brand_size = brand

  const target = pick(body, 'target_unit_price', 'targetUnitPrice')
  if (target !== undefined) {
    const checked = nonNegativeNumber(errors, 'target_unit_price', target, { nullable: true })
    if (checked !== undefined) value.target_unit_price = checked
  }

  const unit = textField(errors, 'unit_label', pick(body, 'unit_label', 'unitLabel'), { max: 40 })
  if (unit !== undefined) value.unit_label = unit

  const image = pick(body, 'image_url', 'imageUrl')
  if (image !== undefined) {
    const checked = checkImageUrl(image)
    if (checked.ok) value.image_url = checked.value
    else fail(errors, 'image_url', 'invalid', checked.message)
  }

  const mode = pick(body, 'order_mode', 'orderMode')
  if (mode !== undefined) {
    if (!ORDER_MODES.includes(mode)) {
      fail(errors, 'order_mode', 'invalid', `order_mode must be one of: ${ORDER_MODES.join(', ')}`)
    } else value.order_mode = mode
  }

  const stores = pick(body, 'preferred_stores', 'preferredStores')
  if (stores !== undefined) {
    const valid =
      Array.isArray(stores) &&
      stores.length <= 10 &&
      stores.every((s) => typeof s === 'string' && s.trim() !== '' && s.trim().length <= 80)
    if (!valid) fail(errors, 'preferred_stores', 'invalid', 'preferred_stores must be up to 10 store names')
    else value.preferred_stores = [...new Set(stores.map(canonicalStore))]
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value }
}

/** Reads packDelta / pack_delta from a PATCH body. Returns undefined, a whole number, or an error. */
export function readPackDelta(body) {
  const raw = pick(body, 'packDelta', 'pack_delta')
  if (raw === undefined) return { delta: undefined }
  if (!Number.isInteger(raw) || Math.abs(raw) > 10_000) {
    return { error: { field: 'packDelta', reason: 'invalid', message: 'packDelta must be a whole number' } }
  }
  return { delta: raw }
}

function normaliseUnit(label) {
  return String(label ?? '').trim().toLowerCase().replace(/\s+/g, '')
}

/**
 * Strict ingestion check for one price snapshot. `item` supplies the default
 * unit label. Returns { ok:true, value } or
 * { ok:false, reason, reasons, message, field? } where `reason` is a stable
 * machine-readable code:
 *   invalid_field | unit_label_mismatch | out_of_stock | subscribe_and_save | unnamed_seller
 */
export function validateSnapshotInput(raw, item) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return reject('invalid_field', 'Snapshot must be a JSON object', 'snapshot')
  }
  const store = typeof raw.store === 'string' ? canonicalStore(raw.store) : ''
  if (!store || store.length > 80) return reject('invalid_field', 'store is required', 'store')

  const priceAud = pick(raw, 'price_aud', 'priceAud')
  if (typeof priceAud !== 'number' || !Number.isFinite(priceAud) || priceAud < 0) {
    return reject('invalid_field', 'price_aud must be a number of 0 or more', 'price_aud')
  }
  const unitPrice = pick(raw, 'unit_price', 'unitPrice')
  if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
    return reject('invalid_field', 'unit_price must be a number of 0 or more', 'unit_price')
  }
  const unitLabelRaw = pick(raw, 'unit_label', 'unitLabel')
  if (unitLabelRaw !== undefined && typeof unitLabelRaw !== 'string') {
    return reject('invalid_field', 'unit_label must be text', 'unit_label')
  }
  const unitLabel = (unitLabelRaw ?? item.unit_label ?? '').trim()
  if (unitLabelRaw !== undefined && item.unit_label && normaliseUnit(unitLabel) !== normaliseUnit(item.unit_label)) {
    return reject(
      'unit_label_mismatch',
      `unit_label "${unitLabel}" does not match the item's "${item.unit_label}"`,
      'unit_label',
    )
  }

  const inStock = pick(raw, 'in_stock', 'inStock')
  if (typeof inStock !== 'boolean') return reject('invalid_field', 'in_stock must be true or false', 'in_stock')

  const subscribe = pick(raw, 'is_subscribe_and_save', 'isSubscribeAndSave')
  if (subscribe !== undefined && typeof subscribe !== 'boolean') {
    return reject('invalid_field', 'is_subscribe_and_save must be true or false', 'is_subscribe_and_save')
  }

  const url = pick(raw, 'product_url', 'productUrl')
  if (typeof url !== 'string' || url.length > 2000 || !/^https?:\/\/\S+$/i.test(url.trim())) {
    return reject('invalid_field', 'product_url must be an http(s) URL', 'product_url')
  }

  let checkedAt = new Date()
  const checkedRaw = pick(raw, 'checked_at', 'checkedAt')
  if (checkedRaw !== undefined) {
    checkedAt = typeof checkedRaw === 'string' ? new Date(checkedRaw) : new Date(NaN)
    if (Number.isNaN(checkedAt.getTime())) {
      return reject('invalid_field', 'checked_at must be an ISO date', 'checked_at')
    }
  }

  const imageRaw = pick(raw, 'image_url', 'imageUrl')
  let imageUrl = null
  if (imageRaw !== undefined) {
    const image = checkImageUrl(imageRaw)
    if (!image.ok) return reject('invalid_field', image.message, 'image_url')
    imageUrl = image.value
  }

  const sellerRaw = pick(raw, 'seller_name', 'sellerName')

  const reasons = []
  const messages = []
  if (inStock === false) {
    reasons.push('out_of_stock')
    messages.push('Out of stock: only in-stock prices are recorded')
  }
  if (subscribe === true || looksLikeSubscribeAndSave(url)) {
    reasons.push('subscribe_and_save')
    messages.push('Subscribe & Save prices are not recorded')
  }
  const sellerIssue = sellerProblem(store, sellerRaw)
  if (sellerIssue) {
    reasons.push('unnamed_seller')
    messages.push(sellerIssue)
  }
  if (reasons.length > 0) return { ok: false, reason: reasons[0], reasons, message: messages.join('; ') }

  return {
    ok: true,
    value: {
      store,
      price_aud: priceAud,
      unit_price: unitPrice,
      unit_label: unitLabel,
      in_stock: true,
      seller_name: typeof sellerRaw === 'string' ? sellerRaw.trim() : null,
      is_subscribe_and_save: false,
      product_url: url.trim(),
      checked_at: checkedAt.toISOString(),
      image_url: imageUrl,
    },
  }
}

function reject(reason, message, field) {
  return { ok: false, reason, reasons: [reason], message, field }
}
