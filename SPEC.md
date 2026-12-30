# Home Stock v1 (Household Stock & Restock Hub)

Home Stock tracks household consumables (nappies, toilet paper, dishwasher tabs and so on), watches prices against a target price per unit, and builds a restock list. It runs on the Grok Build test deploy behind the private app gate. The GitHub Pages build of the original Pantry Tracker is unchanged.

**Nothing ever buys anything.** Approval and "restocked" are only recorded in the database.

## Status

Run 1 (backend, data model, API, crew endpoints, tests) and Run 2 (the three mobile screens) are done.

- [x] Run 1: six fixed categories, validated on every write
- [x] Run 1: `items`, `price_snapshots` tables (additive migration `002`)
- [x] Run 1: strict snapshot ingestion (out of stock, unnamed seller, Subscribe & Save rejected)
- [x] Run 1: restock queue (computed on every read, always current)
- [x] Run 1: migrations inline in code (serverless safe), test proves no disk reads
- [x] Run 1: `/api/health`, items CRUD + PATCH, deals, restock, approve
- [x] Run 1: crew endpoints with optional `X-Crew-Token`
- [x] Run 1: old pantry routes kept reachable (`/api/pantry/items*`)
- [x] Run 1: `PATCH` exported from the Next route handler
- [x] Run 1: demo seed (empty table or `HOME_STOCK_DEMO=true`), flagged `demo`
- [x] Run 1: tests (server/**/*.test.mjs), lint, build
- [x] Run 2: Home Stock UI (stock list, 1-tap status, pack counter, deals, restock view, "Demo data" label)
- [x] Run 2: hosted UI points at `/api/items`, `/api/deals`, `/api/restock`; Pages build keeps the pantry UI
- [x] Run 2: "Mark restocked" now clears the item until a newer price check beats the target (regression test)
- [x] Run 2: demo links are real store search URLs (regression test)
- [x] Run 2: `src/homestock/format.test.ts` (price, time, reason and link helpers)

- [x] 29 Dec 2026: product photos (see "Product photos" below): `items.image_url`, crew fill-only-when-empty, real store photos for the 13 demo items, thumbnails on every card

- [x] 29 Dec 2026: responsive desktop layout at 1024px and wider (see "Desktop layout" below)

## Desktop layout (1024px and wider, hosted build only)

Kelvin approved on 29 Dec 2026 at 22:39 AEDT: "At 1024px and wider, a left sidebar with Stock, Deals and Restock plus the category filters replaces the bottom tab bar. Stock becomes a 3 to 4 column card grid, Deals becomes a sortable table (item, best unit price, target, store, checked), and Restock shows Stock-Up Now and Store Baskets side by side. The phone layout stays exactly as it is."

CSS-first. `homestock.css` ends with one `@media (min-width: 1024px)` layer (the `>=1360px` rule is nested inside it) plus two base rules that hide `.hs-sidebar` and `.hs-table-wrap` by default. No existing rule was edited. Below 1024px nothing changes (390x844 is the reference); the desktop-only elements are `display: none` there, so they are neither visible nor focusable.

Checklist:

- [x] Fixed left sidebar (240px): "Home Stock" title, Stock / Deals / Restock (same state as the tabs, `aria-current="page"`), category filters (All plus the six, `aria-pressed`), "+ Add item" (the existing sheet)
- [x] Phone navigation still resets the category filter to All when leaving a screen; desktop sidebar keeps the selected category
- [x] Choosing a category in the sidebar opens Stock filtered by it; the category and the add-item sheet are held in `HomeStockApp`, shared with the phone pills and header button
- [x] Bottom tab bar, category pills, header "+ Add item" and the Deals cards are hidden at >=1024px
- [x] Content max-width 1280px, offset for the sidebar; the screen header is not sticky on desktop
- [x] Stock: card grid, 3 columns at 1024px, 4 at >=1360px, photos, Plenty/Low/Out and pack counter kept (counter drops under the name so cards fit at 1024px)
- [x] Deals: `<table>` with Item (thumbnail), Live best unit price, Target, % vs target, Store / seller, Checked, Buy Target Hit badge and View link. Sortable headers (`<button>` in `<th aria-sort>`) for Item, Live best unit price, % vs target and Checked. Default order: target hits first, then furthest below target, then A-Z. Phone keeps the cards and the API order
- [x] Sort is a pure function, `src/homestock/dealsSort.ts` (`sortDeals`): missing values go last in both directions, a zero or missing target gives no %, the input array is never mutated. % vs target = (best unit price - target) / target, shown as `−12%` / `+5%`
- [x] Restock: two columns at >=1024px, Stock-Up Now left, Store Baskets right (sticky, `max-height` of the viewport, scrolls inside itself when taller)
- [x] 44px tap targets, existing focus ring, tabular-nums, Cabinet Grotesk + Satoshi
- [x] Tests: `dealsSort.test.ts` (sort logic), `desktopLayout.test.ts` (markup has the tab bar and the sidebar; CSS has one 1024px layer with the 1360px rule nested, desktop-only parts hidden by default, tab bar hidden only inside the layer)
- [x] Browser checked against the local production build with demo data at 1024x768 and 1440x900; 390x844 screenshots are pixel-identical to the previous version on all three screens

The Deals table is rendered next to the phone cards and CSS shows one of the two. The Pages bundle does not include any of this.

## Screens (hosted build only)

`src/main.tsx` renders `src/homestock/HomeStockApp.tsx` only when `import.meta.env.VITE_HOSTED === 'true'` (the Grok Build / Next deploy). The GitHub Pages PWA (`GITHUB_PAGES=true`, `VITE_HOSTED` unset) keeps the pantry UI and the Home Stock code is not in its bundle. Mobile first (checked at 390x844, no horizontal scroll), 44px minimum tap targets, safe-area insets, fixed bottom tab bar: **Stock, Deals, Restock**. Styles are `src/homestock/homestock.css`, every class prefixed `hs-`.

- **Stock** (`GET /api/items`): "Home Stock" header, scrollable category pills (All plus the six), "+ Add item" sheet (name, category, optional pack count, unit label, target unit price, order mode, preferred stores; `POST /api/items`). Each card shows name, brand/size, category, 1-tap Plenty / Low / Out (optimistic `PATCH { stock_status }`), and a - / + pack counter when `pack_count` is set (optimistic `PATCH { packDelta }`). A failed save rolls back, shows an error toast and reloads. "Demo data" label when `demo` is true.
- **Deals** (`GET /api/deals`, already sorted): live best unit price beside the target (for example `$0.36/nappy` vs `$0.38/nappy`), store badge, "Checked 2 h ago", a green **Buy Target Hit** badge when `target_beaten`. No price or no target shows "No price yet" / "No target set". Empty list has its own empty state.
- **Restock** (`GET /api/restock`): **Stock-Up Now** (reason, best price, buy link opening `product_url` in a new tab with `rel="noopener noreferrer"`, Approve toggle via `{ approved }`, "Mark restocked" via `{ restocked: true }`, note "Nothing is bought automatically. You approve every purchase.") and **Store Baskets** (per store: items, price per item, running AUD subtotal, per-item "Restocked"). Each section has an empty state. Only http(s) links are rendered.

## Categories

Fixed set, checked on create, PATCH and crew writes:
`Pantry`, `Fridge & Freezer`, `Bathroom`, `Baby & Nappies`, `Cleaning & Laundry`, `Household`.

## Schema

Migrations are inline strings in `server/migrations.mjs` (the runtime never reads `.sql` files, so the Next serverless bundle cannot hit ENOENT). `migrations/001_pantry_items.sql` stays on disk as a readable copy; a test keeps it identical to the inline text. `002_home_stock` is additive: `pantry_items` and `import_runs` are not altered.

### `items`

| column | type | notes |
| --- | --- | --- |
| id | text pk | `itm_<uuid>`; demo rows `demo_<slug>` |
| name | text | unique case-insensitively |
| category | text | one of the six, DB `CHECK` too |
| stock_status | text | `plenty` (default), `low`, `out` |
| pack_count | integer null | `>= 0` |
| preferred_brand_size | text | e.g. "Huggies Ultra Dry size 4, 112" |
| target_unit_price | numeric null | `>= 0` |
| unit_label | text | e.g. `$/nappy`, `$/roll`, `$/100g` |
| image_url | text null | product photo: `null` or an absolute `https` URL, at most 2048 characters (migration `003`) |
| order_mode | text | `stock_up_now` or `store_basket` (default) |
| preferred_stores | text[] | canonical names, e.g. `Coles` |
| last_restocked_at | timestamptz null | set by "restocked" |
| approved_for_checkout | boolean | default false |
| approved_at | timestamptz null | |
| is_demo | boolean | seeded demo rows |
| created_at, updated_at | timestamptz | |

`approved_for_checkout` lives on the item (extra to the brief) because the restock queue is computed, not stored.

### `price_snapshots`

`id` (identity), `item_id` (FK to items, `ON DELETE CASCADE`), `store`, `price_aud`, `unit_price`, `unit_label`, `in_stock`, `seller_name` (null), `is_subscribe_and_save` (default false), `product_url`, `checked_at`.

Only valid snapshots are ever stored, so every stored row is "valid".

## Snapshot ingestion rules

Applied by `POST /api/items/:id/snapshots` and `POST /api/crew/prices`. The first failing group sets `reason`; every failing rule is listed in `reasons`.

| `reason` | when |
| --- | --- |
| `out_of_stock` | `in_stock === false` |
| `subscribe_and_save` | `is_subscribe_and_save === true`, or the URL looks like Subscribe & Save (`subscribe-and-save`, `subscribe & save`, `snsDetail`, `autoship`, `sns` as a query/path token such as `ref=sns_dp`) |
| `unnamed_seller` | see seller rule below |
| `unit_label_mismatch` | `unit_label` is given and differs from the item's label (so unit prices stay comparable) |
| `invalid_field` | missing/typed wrong: `store`, `price_aud`, `unit_price`, `in_stock` (must be a boolean), `product_url` (http/https), `checked_at` |

**Seller rule.** Marketplace stores (Amazon AU, eBay; matched on the words "amazon" or "ebay") must give a real `seller_name`. Any other store may omit `seller_name`, but if it is given it must not be blank. Placeholders are rejected everywhere: `unknown`, `unnamed`, `n/a`, `none`, `null`, `anonymous`, `various`, `other`, `seller`, `marketplace`, `third party`, `3rd party` (with or without "seller") and punctuation-only values. A named seller such as "Amazon AU" or "bulk_power_au" is accepted. To treat another store as a marketplace, extend `isMarketplaceStore` in `server/homestock/validation.mjs`.

Store names are canonicalised (`amazon`, `amazon.com.au` become `Amazon AU`; `woolies` becomes `Woolworths`).

## Deals, queue and baskets

- **Best price:** per item, take the latest snapshot at each store, then the lowest `unit_price` of those. An old cheap price at a store that has since raised it stops counting.
- **`target_beaten`:** `target_unit_price` is set and the cheapest latest-per-store snapshot is `<= target_unit_price`. If `last_restocked_at` is set, only snapshots with `checked_at` after it count, so "Mark restocked" clears the hit until a newer price check beats the target again (the item itself keeps showing its live best price in `best_snapshot`). In the restock queue, a hit item's `best_snapshot` is the cheapest fresh snapshot, so the buy link matches the hit.
- **Restock queue:** computed in `server/homestock/service.mjs` on every request (no stored copy to go stale). An item is queued when `stock_status` is `low` or `out`, or `target_beaten`. `reason`: `low_stock`, `out_of_stock`, `target_price_hit`, or `both` (stock need and target hit).
- **Approval** is cleared automatically when an item leaves the queue.
- **Store baskets:** an item goes in the basket of its cheapest preferred store that has a price; else its first preferred store (price unknown); else the store of its best snapshot; else `Unassigned`. `basket_price_aud` is that store's latest `price_aud`; `subtotalAud` sums the known ones (rounded to cents).

## API

All JSON. Entity fields are `snake_case`; `packDelta` and the restock response keys `stockUpNow`, `storeBaskets`, `subtotalAud` are camelCase as in the brief. Errors: `{ ok:false, error:<code>, message, ... }`. Request bodies are limited to 1 MB (413).

| method + path | what |
| --- | --- |
| `GET /api/health` | `{ ok, service, time }`, checks the database |
| `GET /api/items` | `{ ok, demo, items }`; each item has `best_snapshot` and `target_beaten` |
| `POST /api/items` | create (201). 400 `validation_failed` with `errors[]`; 409 `duplicate_name` |
| `PATCH /api/items/:id` | any item field; `stock_status` for 1-tap; `{ packDelta: 1 \| -1 }` (atomic, clamped at 0) or `pack_count`, not both |
| `DELETE /api/items/:id` | removes the item and its snapshots; falls back to the old pantry soft-delete for non-Home-Stock ids (see Compatibility) |
| `POST /api/items/:id/snapshots` | one snapshot; 400 `snapshot_rejected` with `reason`, `reasons` |
| `GET /api/deals` | `{ demo, deals[] }` with `best_snapshot`, `target_beaten`, `gap_to_target`; beaten first (biggest gap first), then priced, then unpriced |
| `GET /api/restock` | `{ demo, stockUpNow: [...], storeBaskets: [{ store, items, subtotalAud }] }` |
| `POST /api/restock/:itemId/approve` | records approval (`approved_for_checkout`; `{ approved:false }` undoes). 409 if the item is not queued. `{ restocked:true, packDelta? }` sets `plenty`, `last_restocked_at = now`, clears approval. Never contacts a store |
| `POST /api/crew/stock` | @Pantrywright batch (below) |
| `POST /api/crew/prices` | @Dealwatch batch (below) |

`demo: true` means at least one seeded demo row exists; the UI should show "Demo data". Each item also carries `is_demo`.

## Crew contract

**Auth.** Every `/api` route, including the crew endpoints, requires a signed-in viewer. Set `HOME_STOCK_CREW_TOKEN` to also require the header `X-Crew-Token: <token>` on the two crew endpoints. Token set: the correct header is accepted; a wrong or missing header gets 401 (`crew_token_invalid` / `crew_token_required`). Token not set: a signed-in caller is accepted and the header is ignored. The token is compared in constant time and never logged. Other endpoints are not token-gated.

**`POST /api/crew/stock`** (max 500 rows)

```json
{ "updates": [ { "item_id": "...", "name": "...", "stock_status": "low", "pack_count": 2, "category": "Household" } ] }
```

Match by `item_id`, else case-insensitive `name`. Each row needs `stock_status` and/or `pack_count` (absolute). A row may also carry `image_url`: it fills the item's photo only while the item has none (one conditional `UPDATE ... WHERE image_url IS NULL`), never overwrites one, and is set on items the row creates. An invalid `image_url` rejects the row (`validation_failed`) before anything changes. An unknown name is created only when the row has a valid `category` (then `stock_status` is applied; other fields take defaults); otherwise it is reported as `unknown_item` and nothing is created. Response: `{ ok, updated, created, rejected, results: [{ index, status: updated|created|rejected, item?, reason?, message? }] }`. Row reasons: `invalid_row`, `missing_identifier`, `nothing_to_update`, `validation_failed`, `unknown_item`, `duplicate_name`.

**`POST /api/crew/prices`** (max 500 rows)

```json
{ "snapshots": [ { "item_id": "...", "store": "Amazon AU", "price_aud": 44.8, "unit_price": 0.4, "unit_label": "$/nappy",
                   "in_stock": true, "seller_name": "Amazon AU", "is_subscribe_and_save": false, "product_url": "https://..." } ] }
```

Item is matched by `item_id` or exact (case-insensitive) `name`. A snapshot may also carry `image_url` (same rule as above: fill only when empty, in the same statement as the snapshot insert). An invalid `image_url` rejects the snapshot with `invalid_field`, and any rejected snapshot leaves the image alone. Response: `{ ok, accepted, rejected, results: [{ index, status, snapshot_id? | reason, reasons, message }], deal_flags: [{ item_id, name, store, unit_price, unit_label, target_unit_price, product_url }] }`. `deal_flags` lists items whose target became beaten by this batch (not ones already beaten). A batch with rejections still returns 200.

## Compatibility with the old pantry UI

The hosted pantry UI used `GET/PUT /api/items`, `POST /api/items/replace` and `DELETE /api/items/:id` on the `pantry_items` table. Home Stock now owns `GET/POST /api/items` and `PATCH/DELETE /api/items/:id`, so:

- The old routes are available under `/api/pantry/items` (`GET`, `PUT`), `/api/pantry/items/replace` (`POST`) and `/api/pantry/items/:id` (`DELETE`).
- `src/lib/hosted/client.ts` now calls the `/api/pantry/...` paths, so the current hosted UI keeps working.
- `PUT /api/items` and `POST /api/items/replace` still work on `pantry_items` (no clash).
- `DELETE /api/items/:id` deletes a Home Stock item; if no such Home Stock id exists it soft-deletes the pantry row (so an old cached client still works).
- An old cached client calling `GET /api/items` now receives Home Stock items and will show an empty pantry until reloaded.
- The sheet import (GET only) still seeds `pantry_items` once. It runs lazily for pantry routes only, so a failed import cannot take Home Stock down. Nothing writes to the Google Sheet.

## Product photos

On 29 Dec 2026 Kelvin asked, "Ok the app need images of the products please", and approved adding real store product photos.

- **Field.** `items.image_url` (nullable text). `GET/POST/PATCH /api/items` carry it; `GET /api/deals` and `GET /api/restock` (Stock-Up Now and Store Baskets entries) return it too. Valid: `null` or an absolute `https` URL of at most 2048 characters, no spaces, no embedded login. Anything else (including `""` and `http://`) is `400 validation_failed` with `errors[].field = "image_url"`. Clear a photo with `PATCH { image_url: null }`.
- **Migration `003_item_image_url`** is inline in `server/migrations.mjs` (no `.sql` read at runtime): `ALTER TABLE items ADD COLUMN IF NOT EXISTS image_url TEXT`, then a one-time backfill of the demo photos for `is_demo` rows whose `image_url` is still null. Migrations are recorded, so it runs once: a photo a user clears later is not restored on the next boot, and demo rows that were deleted are not recreated (the backfill only updates rows). A fresh database gets the photos from the seed. The URLs live in `server/homestock/demo-images.mjs`, shared by the seed and the migration.
- **Crew.** `POST /api/crew/stock` and `POST /api/crew/prices` accept optional `image_url` per row (see Crew contract). Fill only when empty; existing requests without it behave as before. `POST /api/items/:id/snapshots` accepts and fills it the same way.
- **UI.** A square thumbnail at the left of every Stock card and Restock card (56px, including Store Baskets rows) and every Deals card (48px). Light neutral tile, `object-fit: contain`, `loading="lazy"`, `alt` = item name, `width`/`height` set. A missing, invalid or failed image shows a category icon (six simple inline SVGs, `role="img"`, labelled "<category> (no photo)"). The Add item sheet has an optional "Photo URL" field sent as `image_url` (https only). On phones up to 480px wide, Stock item names span the width beside the thumbnail, with the category and pack counter below the name. 390x844, no horizontal scroll, Deals prices stay 21px on one line, 44px tap targets, Cabinet Grotesk + Satoshi.
- **Check.** A test asserts that every demo image is an existing bundled asset under `/homestock-photos/` (or an https URL on an allowed host) and is carried by the migration.
- **Hosting.** All 13 demo photos are self-hosted 256x256 WebP files in `public/homestock-photos/`, trimmed of excess white margin. Each source URL returned HTTP 200 with an image content-type when requested with a cross-origin Referer, but three failed when loaded by the browser (Finish, OMO, Colgate), so all are bundled. The GitHub Pages build excludes this folder. API writes still accept only https URLs or null.

### Demo photo sources

All 13 are real store product photos. "Photo" is what the picture shows.

| Demo item | Photo | Source image URL | Bundled asset | Source page |
| --- | --- | --- | --- | --- |
| Rolled oats (Uncle Tobys 1 kg) | Uncle Tobys Rolled Oats Traditional 1kg | https://www.bananablue.com.au/images/product/9310060011030_1.jpg | `/homestock-photos/rolled-oats-uncle-tobys-1-kg.webp` | https://www.adelaidesfinest.com.au/product/11136/uncle-tobys-rolled-oats-traditional-1kg |
| Spaghetti (San Remo 500 g) | San Remo Spaghetti No 5 500g | https://cdn.productimages.coles.com.au/productimages/2/206196.jpg | `/homestock-photos/spaghetti-san-remo-500-g.webp` | https://www.coles.com.au/product/206196 |
| Full cream milk 2 L | Coles Full Cream Milk 2L | https://cdn.productimages.coles.com.au/productimages/4/439693.jpg | `/homestock-photos/full-cream-milk-2-l.webp` | https://www.coles.com.au/product/439693 |
| Free range eggs 12 pack | Sunrise Free Range Eggs 12 Pack 700g | https://cdn.productimages.coles.com.au/productimages/6/6339534.jpg | `/homestock-photos/free-range-eggs-12-pack.webp` | https://www.coles.com.au/product/6339534 |
| Frozen peas 1 kg | Coles Frozen Garden Peas 1kg | https://cdn.productimages.coles.com.au/productimages/9/9054790.jpg | `/homestock-photos/frozen-peas-1-kg.webp` | https://www.coles.com.au/product/9054790 |
| Quilton toilet paper 48 pack | Quilton 3 Ply Toilet Tissue White 48 Pack | https://www.mitre10.com.au/media/catalog/product/7/4/7425275-0.jpg?optimize=high&fit=bounds&height=340&width=340&canvas=340:340 | `/homestock-photos/quilton-toilet-paper-48-pack.webp` | https://www.mitre10.com.au/quilton-3-ply-toilet-tissue-white-48-pack-7425275 |
| Colgate Total toothpaste 110 g | Colgate Total Mint Stripe Toothpaste 110g | https://www.chemistoutlet.com.au/image/cache/catalog/products/21503-600x600.jpg | `/homestock-photos/colgate-total-toothpaste-110-g.webp` | https://www.chemistoutlet.com.au/colgate-total-mint-stripe-toothpaste-110g |
| Huggies Ultra Dry nappies size 4 (112) | Huggies Ultra Dry Nappies Boys Size 4 (10-15kg) **108** Pack | https://cdn.productimages.coles.com.au/productimages/4/4315455.jpg | `/homestock-photos/huggies-ultra-dry-nappies-size-4-112.webp` | https://www.coles.com.au/product/huggies-ultra-dry-nappies-boys-size-4-(10-15kg)-108-pack-4315455 |
| Huggies baby wipes 3 x 80 | Huggies Baby Wipes Fragrance Free 80 Wipes Per Pack 3 Pack | https://cdn.metcash.media/image/upload/w_1500,h_1500,c_pad,b_auto/igashop/images/889996.jpg | `/homestock-photos/huggies-baby-wipes-3-x-80.webp` | https://www.igashop.com.au/product/huggies-baby-wipes-fragrance-free-80-wipes-per-pack-889996 |
| Finish Quantum dishwasher tabs 80 | Finish Quantum All In One Dishwasher Tablets Lemon 80 tabs | https://mcgrocer.com/cdn/shop/files/9e6efde7d804c8e277db02c3e68aa5447fe74784759d2410ccb1c52d17091469.jpg?v=1791846482 | `/homestock-photos/finish-quantum-dishwasher-tabs-80.webp` | https://mcgrocer.com/products/finish-quantum-all-in-one-dishwasher-tablets-lemon-80-tabs-m202606712 |
| OMO laundry liquid 4 L | OMO Ultimate Liquid Laundry Detergent 4L | https://cdn0.woolworths.media/content/wowproductimages/large/396944.jpg | `/homestock-photos/omo-laundry-liquid-4-l.webp` | https://www.woolworths.com.au/shop/productdetails/396944/omo-ultimate-liquid-laundry-detergent |
| Glad kitchen tidy bin bags 50 | Glad Small Kitchen Tidy Bags 50 Pack | https://cdn.metcash.media/image/upload/w_1500,h_1500,c_pad,b_auto/igashop/images/497647.jpg | `/homestock-photos/glad-kitchen-tidy-bin-bags-50.webp` | https://www.igashop.com.au/product/glad-small-kitchen-tidy-bags-497647 |
| Energizer AAA batteries 24 pack | Energizer Max AAA 24 Battery Pack | https://www.jbhifi.com.au/cdn/shop/products/336049-Product-0-I-638216954405202722.jpg?height=630&pad_color=ffffff&v=1686098704&width=1200 | `/homestock-photos/energizer-aaa-batteries-24-pack.webp` | https://www.jbhifi.com.au/products/energizer-max-aaa-24-battery-pack |

**Huggies pack-size discrepancy.** The demo item (and its made-up prices and `$/nappy` unit price) is the 112-nappy pack, but no 112 pack was found. The photo is the same product and size (Ultra Dry, Boys, Size 4, 10-15kg) in the 108 pack at Coles. The item name and demo prices were not changed, so the picture's pack count (108) differs from the item's (112).

## Typography (hosted build only)

Added 28 Dec 2026 after Kelvin asked to try different fonts. Pairing: **Cabinet Grotesk Extrabold + Satoshi Medium**, #37 on Fontshare Pairs (https://www.fontshare.com/pairs).

- Cabinet Grotesk (`--hs-display`, 700/800, slight negative tracking): screen titles, card titles, section headings, basket store names, big prices.
- Satoshi (`--hs-font`, 400/500/700): body, labels, buttons, tab bar, inputs. Set on `.hs-app` only; `src/index.css` and the Pages build are untouched. Uppercase kickers and labels get small positive tracking.
- Prices, unit prices, subtotals and pack counts use `tabular-nums`.
- Loading: `HomeStockApp` injects `<link>` tags (preconnect plus two stylesheets) on mount, skipping any already in the head. Requested one family per URL: the combined `f[]=cabinet-grotesk&f[]=satoshi` URL returned General Sans instead of Satoshi when checked. The Pages bundle does not load Fontshare.

## Storage and demo data

- `DATABASE_URL` set: Postgres. Unset: file-backed PGlite under `.data/` (refused on hosted runtimes). Tests use in-memory PGlite and need no `DATABASE_URL`.
- Demo seed (`server/homestock/seed.mjs`): 13 Australian household items across all six categories with snapshots at Coles, Woolworths, Amazon AU, Chemist Warehouse, Big W and eBay (made-up prices; some targets beaten, some low/out). Snapshot URLs are real store search pages for the product (for example `https://www.chemistwarehouse.com.au/search?searchtext=...`), so buy links land somewhere sensible; they are still demo data. A database seeded before Run 2 keeps its old `example.com.au` links until the demo rows are re-seeded. Seeded once when `items` is empty; `HOME_STOCK_DEMO=true` tops up missing demo rows even if real items exist. A marker row stops it returning after everything is deleted. Rows have `is_demo = true`. It never writes to `pantry_items`.

## Tests

`npm test` runs vitest (`src/**/*.test.ts` and `server/**/*.test.mjs`), the gas-merge check and the expiry screenshot check. Home Stock tests cover validation, the three snapshot rejections, queue reasons, deals, basket grouping and subtotals, pack counter, approve, crew endpoints and token handling, demo seed, route compatibility, and migrations without a migrations directory. Photo tests (`server/homestock/images.test.mjs`, `src/homestock/itemImage.test.ts`): `image_url` validation, items/deals/restock output, migration `003` on an existing database (column added, demo rows backfilled, user rows untouched, cleared images and deleted demo rows not restored), crew fill-only-when-empty for both endpoints (including rejected snapshots leaving the image alone), the demo-host check, and the placeholder fallback.

## Open questions

- No endpoint yet to clear demo data in one go, and no way to refresh demo URLs on an already-seeded database.
- The UI has no component tests (no DOM test environment in the repo); it was checked in a browser at 390x844 against the real API and demo data. Pure helpers are unit tested.
- "Approve" only records a decision. There is still no purchase flow, by design.

## Retired GitHub Pages site (30 December 2026)

- [x] Both image backfill defaults use `https://homestock-thumbs.vercel.app/thumbs/`.
- [x] A fresh database imports the bundled `public/fixtures/pantry-live-items.json`; `PANTRY_SHEET_GET_URL` still overrides it with a remote GET.
- [x] `src/lib/retiredPagesUrls.test.ts` fails if the old Pages address appears in `src/`, `scripts/` or `apps-script/`.
