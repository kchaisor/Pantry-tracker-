import { describe, expect, it } from 'vitest'
import { defaultDir, formatPercentVsTarget, percentVsTarget, sortDeals, type SortableDeal } from './dealsSort.ts'

const deal = (
  name: string,
  unit: number | null,
  target: number | null,
  checked: string | null = '2026-12-29T00:00:00Z',
  beaten = false,
): SortableDeal => ({
  name,
  target_unit_price: target,
  target_beaten: beaten,
  best_snapshot: unit == null ? null : { unit_price: unit, checked_at: checked ?? 'not a date' },
})
const names = (list: SortableDeal[]) => list.map((d) => d.name)

describe('percentVsTarget', () => {
  it('is relative to the target', () => {
    expect(percentVsTarget(deal('a', 0.9, 1))).toBeCloseTo(-10)
    expect(percentVsTarget(deal('a', 1.5, 1))).toBeCloseTo(50)
  })
  it('is null without a price, a target, or with a zero target', () => {
    expect(percentVsTarget(deal('a', null, 1))).toBeNull()
    expect(percentVsTarget(deal('a', 1, null))).toBeNull()
    expect(percentVsTarget(deal('a', 1, 0))).toBeNull()
    expect(percentVsTarget(deal('a', Number.NaN, 1))).toBeNull()
  })
})

describe('formatPercentVsTarget', () => {
  it('shows sign and rounds', () => {
    expect(formatPercentVsTarget(-12.4)).toBe('−12%')
    expect(formatPercentVsTarget(5.5)).toBe('+6%')
    expect(formatPercentVsTarget(0.2)).toBe('0%')
    expect(formatPercentVsTarget(null)).toBe('—')
  })
})

describe('sortDeals', () => {
  const list = [
    deal('Bin bags', 0.2, 0.25),
    deal('Nappies', 0.4, 0.38),
    deal('Milk', null, 1.2),
    deal('Batteries', 0.5, 0.6, '2026-12-28T00:00:00Z', true),
    deal('Tabs', 0.3, 0),
    deal('Eggs', 0.5, 0.5, null),
  ]

  it('default order puts target hits first, then furthest below target, missing last', () => {
    expect(names(sortDeals(list, null, 'asc'))).toEqual(['Batteries', 'Bin bags', 'Eggs', 'Nappies', 'Milk', 'Tabs'])
  })

  it('sorts by item name in both directions', () => {
    expect(names(sortDeals(list, 'item', 'asc'))).toEqual(['Batteries', 'Bin bags', 'Eggs', 'Milk', 'Nappies', 'Tabs'])
    expect(names(sortDeals(list, 'item', 'desc'))).toEqual(['Tabs', 'Nappies', 'Milk', 'Eggs', 'Bin bags', 'Batteries'])
  })

  it('sorts by unit price with missing prices last in both directions', () => {
    expect(names(sortDeals(list, 'unit', 'asc'))).toEqual(['Bin bags', 'Tabs', 'Nappies', 'Batteries', 'Eggs', 'Milk'])
    expect(names(sortDeals(list, 'unit', 'desc'))).toEqual(['Batteries', 'Eggs', 'Nappies', 'Tabs', 'Bin bags', 'Milk'])
  })

  it('sorts by % vs target; no price or a zero/missing target goes last in both directions', () => {
    expect(names(sortDeals(list, 'pct', 'asc'))).toEqual(['Bin bags', 'Batteries', 'Eggs', 'Nappies', 'Milk', 'Tabs'])
    expect(names(sortDeals(list, 'pct', 'desc'))).toEqual(['Nappies', 'Eggs', 'Batteries', 'Bin bags', 'Milk', 'Tabs'])
  })

  it('sorts by checked time; unparseable or absent times go last in both directions', () => {
    const asc = names(sortDeals(list, 'checked', 'asc'))
    const desc = names(sortDeals(list, 'checked', 'desc'))
    expect(asc[0]).toBe('Batteries')
    expect(asc.slice(-2)).toEqual(['Eggs', 'Milk'])
    expect(desc.slice(-2)).toEqual(['Eggs', 'Milk'])
    expect(desc[desc.length - 3]).toBe('Batteries')
  })

  it('does not mutate the input array or its items', () => {
    const input = [deal('B', 2, 1), deal('A', 1, 1)]
    const copy = JSON.parse(JSON.stringify(input))
    const out = sortDeals(input, 'item', 'asc')
    expect(out).not.toBe(input)
    expect(names(input)).toEqual(['B', 'A'])
    expect(input).toEqual(copy)
  })

  it('handles an empty list and keeps the original order for full ties', () => {
    expect(sortDeals([], 'unit', 'asc')).toEqual([])
    const tied = [deal('Same', 1, 1), deal('Same', 1, 1, '2026-01-01T00:00:00Z')]
    expect(sortDeals(tied, 'unit', 'desc')).toEqual(tied)
  })

  it('has sensible first-click directions', () => {
    expect(defaultDir('item')).toBe('asc')
    expect(defaultDir('unit')).toBe('asc')
    expect(defaultDir('pct')).toBe('asc')
    expect(defaultDir('checked')).toBe('desc')
  })
})
