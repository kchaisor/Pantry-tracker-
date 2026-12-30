// Typed client for the Home Stock API (see SPEC.md). Entity fields are snake_case.

export const CATEGORIES = [
  'Pantry',
  'Fridge & Freezer',
  'Bathroom',
  'Baby & Nappies',
  'Cleaning & Laundry',
  'Household',
] as const

export type StockStatus = 'plenty' | 'low' | 'out'
export type OrderMode = 'stock_up_now' | 'store_basket'
export type RestockReason = 'low_stock' | 'out_of_stock' | 'target_price_hit' | 'both'

export interface Snapshot {
  id: number
  item_id: string
  store: string
  price_aud: number
  unit_price: number
  unit_label: string
  in_stock: boolean
  seller_name: string | null
  product_url: string
  checked_at: string
}

export interface Item {
  id: string
  name: string
  category: string
  stock_status: StockStatus
  pack_count: number | null
  preferred_brand_size: string
  target_unit_price: number | null
  unit_label: string
  image_url: string | null
  order_mode: OrderMode
  preferred_stores: string[]
  last_restocked_at: string | null
  approved_for_checkout: boolean
  is_demo: boolean
  best_snapshot?: Snapshot | null
  target_beaten?: boolean
}

export interface Deal {
  item_id: string
  name: string
  category: string
  image_url: string | null
  stock_status: StockStatus
  unit_label: string
  target_unit_price: number | null
  best_snapshot: Snapshot | null
  target_beaten: boolean
  gap_to_target: number | null
}

export interface RestockEntry {
  item_id: string
  name: string
  category: string
  image_url: string | null
  reason: RestockReason
  stock_status: StockStatus
  pack_count: number | null
  unit_label: string
  target_unit_price: number | null
  order_mode: OrderMode
  preferred_stores: string[]
  best_snapshot: Snapshot | null
  approved_for_checkout: boolean
  basket_price_aud?: number | null
}

export interface StoreBasket {
  store: string
  items: RestockEntry[]
  subtotalAud: number
}

export interface Restock {
  demo: boolean
  stockUpNow: RestockEntry[]
  storeBaskets: StoreBasket[]
}

export interface NewItem {
  name: string
  category: string
  pack_count?: number
  unit_label?: string
  target_unit_price?: number
  image_url?: string
  order_mode: OrderMode
  preferred_stores: string[]
}

interface ErrorBody {
  message?: string
  errors?: { message?: string }[]
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    })
  } catch {
    throw new Error('Cannot reach the server. Check your connection.')
  }
  if (res.status === 401 || res.status === 403) throw new Error('Please sign in again.')
  const body = (await res.json().catch(() => null)) as (T & ErrorBody) | null
  if (!res.ok || body === null) {
    const detail = body?.errors?.map((e) => e.message).filter(Boolean).join(' ')
    throw new Error(detail || body?.message || `Request failed (${res.status})`)
  }
  return body
}

const json = (value: unknown) => JSON.stringify(value)

export const homeStockApi = {
  items: () => request<{ demo: boolean; items: Item[] }>('/api/items'),
  deals: () => request<{ demo: boolean; deals: Deal[] }>('/api/deals'),
  restock: () => request<Restock>('/api/restock'),
  createItem: (item: NewItem) => request<{ item: Item }>('/api/items', { method: 'POST', body: json(item) }),
  setStatus: (id: string, stock_status: StockStatus) =>
    request<{ item: Item }>(`/api/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: json({ stock_status }),
    }),
  bumpPack: (id: string, packDelta: 1 | -1) =>
    request<{ item: Item }>(`/api/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: json({ packDelta }),
    }),
  approve: (id: string, approved: boolean) =>
    request<{ approved_for_checkout: boolean }>(`/api/restock/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: json({ approved }),
    }),
  markRestocked: (id: string) =>
    request<{ restocked: boolean }>(`/api/restock/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: json({ restocked: true }),
    }),
}
