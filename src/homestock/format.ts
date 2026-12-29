// Display helpers for Home Stock. Pure, so they are unit tested.

/** "$0.32/nappy" from 0.3214 and "$/nappy". Labels without "$/" are appended as text. */
export function formatUnitPrice(price: number, label: string): string {
  const digits = price < 0.1 ? 3 : 2
  const amount = `$${price.toFixed(digits)}`
  const trimmed = label.trim()
  if (!trimmed) return amount
  return trimmed.startsWith('$/') ? `${amount}/${trimmed.slice(2)}` : `${amount} ${trimmed}`
}

export function formatMoney(value: number): string {
  return `$${value.toFixed(2)}`
}

/** "5 min ago", "3 h ago", "2 d ago"; older than 30 days shows the date. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return 'unknown'
  const minutes = Math.max(0, Math.round((now - then) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days <= 30) return `${days} d ago`
  return new Date(then).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

const REASONS = {
  low_stock: 'Running low',
  out_of_stock: 'Out of stock',
  target_price_hit: 'Target price hit',
  both: 'Low stock + target price hit',
} as const

export function reasonLabel(reason: string): string {
  return REASONS[reason as keyof typeof REASONS] ?? 'Needs restock'
}

/** Item photos are rendered from https URLs or the bundled demo photos; anything else shows the category placeholder. */
export function safeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null
  if (/^\/homestock-photos\/[a-z0-9-]+\.webp$/.test(value)) return value
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

/** Only http(s) links are ever rendered as buy links. */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}
