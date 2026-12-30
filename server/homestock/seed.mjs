import { DEMO_IMAGES, demoId, slugify } from './demo-images.mjs'
import { insertItem } from './service.mjs'

// Demo data for the Home Stock tables only. It never touches pantry_items.
// Prices are made-up examples, not real shelf prices.

// Demo links are real store search pages for the product, not product pages.
// The prices stay made-up demo data.
const SEARCH_URLS = {
  coles: (q) => `https://www.coles.com.au/search?q=${q}`,
  woolworths: (q) => `https://www.woolworths.com.au/shop/search/products?searchTerm=${q}`,
  'amazon-au': (q) => `https://www.amazon.com.au/s?k=${q}`,
  'chemist-warehouse': (q) => `https://www.chemistwarehouse.com.au/search?searchtext=${q}`,
  'big-w': (q) => `https://www.bigw.com.au/search?q=${q}`,
  ebay: (q) => `https://www.ebay.com.au/sch/i.html?_nkw=${q}`,
}

export const demoUrl = (storeSlug, productName) =>
  (SEARCH_URLS[storeSlug] ?? SEARCH_URLS.coles)(encodeURIComponent(productName))

function shop(store, slug, price, units, extra = {}) {
  return { store, slug, price, unit_price: price / units, ...extra }
}

const DEMO_ITEMS = [
  {
    name: 'Rolled oats (Uncle Tobys 1 kg)', category: 'Pantry', stock_status: 'plenty', pack_count: 2,
    unit_label: '$/100g', target_unit_price: 0.3, order_mode: 'store_basket', preferred_stores: ['Woolworths', 'Coles'],
    shops: [shop('Coles', 'oats', 3.5, 10), shop('Woolworths', 'oats', 2.9, 10)],
  },
  {
    name: 'Spaghetti (San Remo 500 g)', category: 'Pantry', stock_status: 'low', pack_count: 1,
    unit_label: '$/100g', target_unit_price: 0.2, order_mode: 'store_basket', preferred_stores: ['Coles'],
    shops: [shop('Coles', 'spaghetti', 1.2, 5), shop('Woolworths', 'spaghetti', 1.3, 5)],
  },
  {
    name: 'Full cream milk 2 L', category: 'Fridge & Freezer', stock_status: 'low', pack_count: 1,
    unit_label: '$/L', target_unit_price: 1.2, order_mode: 'store_basket', preferred_stores: ['Woolworths'],
    shops: [shop('Coles', 'milk', 2.5, 2), shop('Woolworths', 'milk', 2.35, 2)],
  },
  {
    name: 'Free range eggs 12 pack', category: 'Fridge & Freezer', stock_status: 'out', pack_count: 0,
    unit_label: '$/egg', target_unit_price: 0.5, order_mode: 'store_basket', preferred_stores: ['Coles'],
    shops: [shop('Coles', 'eggs', 6.5, 12), shop('Woolworths', 'eggs', 6.9, 12)],
  },
  {
    name: 'Frozen peas 1 kg', category: 'Fridge & Freezer', stock_status: 'plenty', pack_count: 3,
    unit_label: '$/100g', target_unit_price: 0.25, order_mode: 'store_basket', preferred_stores: [],
    shops: [shop('Coles', 'peas', 3, 10), shop('Woolworths', 'peas', 3.2, 10)],
  },
  {
    name: 'Quilton toilet paper 48 pack', category: 'Bathroom', stock_status: 'low', pack_count: 1,
    unit_label: '$/roll', target_unit_price: 0.55, order_mode: 'stock_up_now', preferred_stores: ['Amazon AU'],
    shops: [
      shop('Amazon AU', 'quilton-48', 24.5, 48, { seller: 'Amazon AU' }),
      shop('Coles', 'quilton-48', 28, 48),
      shop('Woolworths', 'quilton-48', 29, 48),
    ],
  },
  {
    name: 'Colgate Total toothpaste 110 g', category: 'Bathroom', stock_status: 'plenty', pack_count: 3,
    unit_label: '$/100g', target_unit_price: 2.5, order_mode: 'store_basket', preferred_stores: ['Chemist Warehouse'],
    shops: [shop('Chemist Warehouse', 'colgate', 2.99, 1.1), shop('Woolworths', 'colgate', 4.5, 1.1)],
  },
  {
    name: 'Huggies Ultra Dry nappies size 4 (112)', category: 'Baby & Nappies', stock_status: 'low', pack_count: 1,
    unit_label: '$/nappy', target_unit_price: 0.38, order_mode: 'stock_up_now', preferred_stores: ['Chemist Warehouse', 'Big W'],
    shops: [
      shop('Chemist Warehouse', 'huggies-s4', 39.99, 112),
      shop('Big W', 'huggies-s4', 45, 112),
      shop('Amazon AU', 'huggies-s4', 44.99, 112, { seller: 'Amazon AU' }),
    ],
  },
  {
    name: 'Huggies baby wipes 3 x 80', category: 'Baby & Nappies', stock_status: 'out', pack_count: 0,
    unit_label: '$/wipe', target_unit_price: 0.02, order_mode: 'store_basket', preferred_stores: ['Big W'],
    shops: [shop('Big W', 'wipes', 4.5, 240), shop('Chemist Warehouse', 'wipes', 5.49, 240)],
  },
  {
    name: 'Finish Quantum dishwasher tabs 80', category: 'Cleaning & Laundry', stock_status: 'plenty', pack_count: 2,
    unit_label: '$/tab', target_unit_price: 0.28, order_mode: 'store_basket', preferred_stores: ['Coles'],
    shops: [shop('Coles', 'finish-80', 21, 80), shop('Woolworths', 'finish-80', 24, 80)],
  },
  {
    name: 'OMO laundry liquid 4 L', category: 'Cleaning & Laundry', stock_status: 'low', pack_count: 1,
    unit_label: '$/L', target_unit_price: 4.75, order_mode: 'store_basket', preferred_stores: ['Woolworths'],
    shops: [shop('Coles', 'omo-4l', 22, 4), shop('Woolworths', 'omo-4l', 21, 4)],
  },
  {
    name: 'Glad kitchen tidy bin bags 50', category: 'Household', stock_status: 'plenty', pack_count: 2,
    unit_label: '$/bag', target_unit_price: 0.12, order_mode: 'store_basket', preferred_stores: ['Big W'],
    shops: [shop('Big W', 'glad-50', 7, 50), shop('Coles', 'glad-50', 7.5, 50)],
  },
  {
    name: 'Energizer AAA batteries 24 pack', category: 'Household', stock_status: 'plenty', pack_count: 1,
    unit_label: '$/battery', target_unit_price: 0.6, order_mode: 'stock_up_now', preferred_stores: ['eBay'],
    shops: [
      shop('eBay', 'aaa-24', 13, 24, { seller: 'bulk_power_au' }),
      shop('Amazon AU', 'aaa-24', 17.5, 24, { seller: 'Amazon AU' }),
    ],
  },
]

async function insertDemoItem(db, demo) {
  const id = demoId(demo.name)
  const { shops, ...rest } = demo
  const fields = { ...rest, image_url: DEMO_IMAGES[demo.name] ?? null }
  const item = await insertItem(db, fields, { id, isDemo: true })
  if (!item) return false // already there from an earlier boot
  for (const [offset, s] of shops.entries()) {
    await db.query(
      `insert into price_snapshots (item_id, store, price_aud, unit_price, unit_label, in_stock,
         seller_name, is_subscribe_and_save, product_url, checked_at)
       values ($1,$2,$3,$4,$5,true,$6,false,$7, now() - ($8 || ' hours')::interval)`,
      [id, s.store, s.price.toFixed(2), s.unit_price.toFixed(4), fields.unit_label, s.seller ?? null, demoUrl(slugify(s.store), fields.name), String(offset * 3 + 1)],
    )
  }
  return true
}

/**
 * Seeds demo rows once, when the items table is empty. HOME_STOCK_DEMO=true
 * tops up any missing demo rows even when real items exist (idempotent by id).
 * A marker row stops the demo coming back after everything is deleted.
 */
export async function seedDemoIfNeeded(db, env = process.env) {
  const forced = String(env.HOME_STOCK_DEMO ?? '').toLowerCase() === 'true'
  if (!forced) {
    const marker = await db.query("select 1 from schema_migrations where name = 'seed:home-stock-demo'")
    if (marker.rows.length > 0) return 0
    const count = await db.query('select count(*)::int as n from items')
    if (Number(count.rows[0].n) > 0) return 0
  }
  let seeded = 0
  for (const demo of DEMO_ITEMS) if (await insertDemoItem(db, demo)) seeded += 1
  await db.query("insert into schema_migrations (name) values ('seed:home-stock-demo') on conflict (name) do nothing")
  return seeded
}
