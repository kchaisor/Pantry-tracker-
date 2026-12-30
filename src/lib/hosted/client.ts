import { normalizeItem } from '../backup.ts'
import type { PantryItem } from '../../types.ts'

async function send(path: string, init?: RequestInit): Promise<{ items?: unknown } | null> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  if (res.status === 401 || res.status === 403) return null
  if (!res.ok) throw new Error(`Pantry request failed (${res.status})`)
  return res.json()
}

export async function loadItems() {
  const body = await send('/api/pantry/items')
  if (!body || !Array.isArray(body.items)) return []
  return body.items
    .map((row: unknown) => normalizeItem(row))
    .filter((item): item is PantryItem => item !== null)
}

export async function saveItem(item: PantryItem) {
  const body = await send('/api/pantry/items', { method: 'PUT', body: JSON.stringify(item) })
  if (!body) throw new Error('Could not save this item.')
}

export async function deleteItem(id: string) {
  const body = await send(`/api/pantry/items/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!body) throw new Error('Could not delete this item.')
}

export async function replaceAll(items: PantryItem[]) {
  const body = await send('/api/pantry/items/replace', {
    method: 'POST',
    body: JSON.stringify({ items }),
  })
  if (!body) throw new Error('Could not replace the pantry.')
}
