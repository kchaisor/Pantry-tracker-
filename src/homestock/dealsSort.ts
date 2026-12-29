// Sorting for the desktop Deals table. Pure and non-mutating, so it is unit tested.
import type { Deal } from './api.ts'

export type DealSortKey = 'item' | 'unit' | 'pct' | 'checked'
export type SortDir = 'asc' | 'desc'

export type SortableDeal = Pick<Deal, 'name' | 'target_unit_price' | 'target_beaten'> & {
  best_snapshot: { unit_price: number; checked_at: string } | null
}

/** Direction a column starts in when first chosen: names A-Z, cheapest first, furthest below target first, newest first. */
export function defaultDir(key: DealSortKey): SortDir {
  return key === 'checked' ? 'desc' : 'asc'
}

/** Live best unit price against the target, in percent (negative = below target). Null without a price or a target above zero. */
export function percentVsTarget(deal: SortableDeal): number | null {
  const price = deal.best_snapshot?.unit_price
  const target = deal.target_unit_price
  if (typeof price !== 'number' || !Number.isFinite(price)) return null
  if (typeof target !== 'number' || !Number.isFinite(target) || target <= 0) return null
  return ((price - target) / target) * 100
}

/** "−12%", "+5%", "0%"; "—" when there is nothing to compare. */
export function formatPercentVsTarget(pct: number | null): string {
  if (pct == null || !Number.isFinite(pct)) return '—'
  const rounded = Math.round(pct)
  if (rounded === 0) return '0%'
  return `${rounded < 0 ? '−' : '+'}${Math.abs(rounded)}%`
}

function sortValue(deal: SortableDeal, key: DealSortKey): string | number | null {
  switch (key) {
    case 'item':
      return deal.name.trim() === '' ? null : deal.name
    case 'unit': {
      const price = deal.best_snapshot?.unit_price
      return typeof price === 'number' && Number.isFinite(price) ? price : null
    }
    case 'pct':
      return percentVsTarget(deal)
    case 'checked': {
      const time = deal.best_snapshot ? Date.parse(deal.best_snapshot.checked_at) : NaN
      return Number.isNaN(time) ? null : time
    }
  }
}

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, 'en', { sensitivity: 'base' })
  return (a as number) - (b as number)
}

/**
 * Returns a new sorted array. `key: null` is the default order: target hits first, then the
 * furthest below target, then A-Z. For a chosen column, missing values go last in both directions.
 */
export function sortDeals<T extends SortableDeal>(deals: readonly T[], key: DealSortKey | null, dir: SortDir): T[] {
  const sign = dir === 'desc' ? -1 : 1
  const byName = (a: T, b: T) => compareValues(a.name, b.name)
  const byValue = (field: DealSortKey, direction: number) => (a: T, b: T) => {
    const x = sortValue(a, field)
    const y = sortValue(b, field)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return direction * compareValues(x, y)
  }
  const primary = key === null ? byValue('pct', 1) : byValue(key, sign)
  return [...deals].sort((a, b) => {
    if (key === null && a.target_beaten !== b.target_beaten) return a.target_beaten ? -1 : 1
    return primary(a, b) || byName(a, b)
  })
}
