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

**Auth.** Set `HOME_STOCK_CREW_TOKEN` to require the header `X-Crew-Token: <token>` on the two crew endpoints. Token set: the correct header is accepted; a wrong or missing header gets 401 (`crew_token_invalid` / `crew_token_required`). Token not set: requests are accepted (the private app gate is the protection) and the header is ignored. The token is compared in constant time and never logged. Other endpoints are not token-gated.

**`POST /api/crew/stock`** (max 500 rows)

```json
{ "updates": [ { "item_id": "...", "name": "...", "stock_status": "low", "pack_count": 2, "category": "Household" } ] }
```

Match by `item_id`, else case-insensitive `name`. Each row needs `stock_status` and/or `pack_count` (absolute). An unknown name is created only when the row has a valid `category` (then `stock_status` is applied; other fields take defaults); otherwise it is reported as `unknown_item` and nothing is created. Response: `{ ok, updated, created, rejected, results: [{ index, status: updated|created|rejected, item?, reason?, message? }] }`. Row reasons: `invalid_row`, `missing_identifier`, `nothing_to_update`, `validation_failed`, `unknown_item`, `duplicate_name`.

**`POST /api/crew/prices`** (max 500 rows)

```json
{ "snapshots": [ { "item_id": "...", "store": "Amazon AU", "price_aud": 44.8, "unit_price": 0.4, "unit_label": "$/nappy",
                   "in_stock": true, "seller_name": "Amazon AU", "is_subscribe_and_save": false, "product_url": "https://..." } ] }
```

Item is matched by `item_id` or exact (case-insensitive) `name`. Response: `{ ok, accepted, rejected, results: [{ index, status, snapshot_id? | reason, reasons, message }], deal_flags: [{ item_id, name, store, unit_price, unit_label, target_unit_price, product_url }] }`. `deal_flags` lists items whose target became beaten by this batch (not ones already beaten). A batch with rejections still returns 200.

## Compatibility with the old pantry UI

The hosted pantry UI used `GET/PUT /api/items`, `POST /api/items/replace` and `DELETE /api/items/:id` on the `pantry_items` table. Home Stock now owns `GET/POST /api/items` and `PATCH/DELETE /api/items/:id`, so:

- The old routes are available under `/api/pantry/items` (`GET`, `PUT`), `/api/pantry/items/replace` (`POST`) and `/api/pantry/items/:id` (`DELETE`).
- `src/lib/hosted/client.ts` now calls the `/api/pantry/...` paths, so the current hosted UI keeps working.
- `PUT /api/items` and `POST /api/items/replace` still work on `pantry_items` (no clash).
- `DELETE /api/items/:id` deletes a Home Stock item; if no such Home Stock id exists it soft-deletes the pantry row (so an old cached client still works).
- An old cached client calling `GET /api/items` now receives Home Stock items and will show an empty pantry until reloaded.
- The sheet import (GET only) still seeds `pantry_items` once. It runs lazily for pantry routes only, so a failed import cannot take Home Stock down. Nothing writes to the Google Sheet.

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

`npm test` runs vitest (`src/**/*.test.ts` and `server/**/*.test.mjs`), the gas-merge check and the expiry screenshot check. Home Stock tests cover validation, the three snapshot rejections, queue reasons, deals, basket grouping and subtotals, pack counter, approve, crew endpoints and token handling, demo seed, route compatibility, and migrations without a migrations directory.

## Open questions

- No endpoint yet to clear demo data in one go, and no way to refresh demo URLs on an already-seeded database.
- The UI has no component tests (no DOM test environment in the repo); it was checked in a browser at 390x844 against the real API and demo data. Pure helpers are unit tested.
- "Approve" only records a decision. There is still no purchase flow, by design.
