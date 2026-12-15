import type { PantryItem } from '../../types.ts'

/** Sheet / Apps Script row. `image_url` is column N; `brand` is column M. */
export interface SheetItemRow {
  id: string
  name: string
  quantity: number
  unit: string
  category: string
  expiryDate: string | null
  notes: string
  lowStockThreshold: number | null
  barcode: string
  createdAt: number
  updatedAt: number
  deleted: boolean
  brand: string
  image_url: string
}

/** GET sync body. The importer accepts this shape and nothing that writes. */
export interface SheetGetPayload {
  ok?: boolean
  error?: string
  items: SheetItemRow[]
}

export interface ImportMapping {
  sourceCount: number
  items: PantryItem[]
}

export type PantryAccess = 'signed-out' | 'forbidden' | 'ok'

export interface HostedViewer {
  email: string
  name: string
}

export interface HostedSession {
  state: PantryAccess
  email: string
  name: string
  devSignIn: boolean
  allowlistConfigured: boolean
}
