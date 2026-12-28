import { describe, expect, it } from 'vitest'
import { formatMoney, formatUnitPrice, reasonLabel, safeUrl, timeAgo } from './format.ts'

describe('formatUnitPrice', () => {
  it('writes $/nappy labels as $0.32/nappy', () => {
    expect(formatUnitPrice(0.3214, '$/nappy')).toBe('$0.32/nappy')
    expect(formatUnitPrice(0.38, '$/nappy')).toBe('$0.38/nappy')
  })
  it('keeps three decimals for tiny prices', () => {
    expect(formatUnitPrice(0.0188, '$/wipe')).toBe('$0.019/wipe')
  })
  it('handles labels without $/ and empty labels', () => {
    expect(formatUnitPrice(2, 'per kg')).toBe('$2.00 per kg')
    expect(formatUnitPrice(2, '')).toBe('$2.00')
  })
})

describe('timeAgo', () => {
  const now = Date.parse('2026-12-28T12:00:00Z')
  it('uses minutes, hours, days', () => {
    expect(timeAgo('2026-12-28T11:59:40Z', now)).toBe('just now')
    expect(timeAgo('2026-12-28T11:30:00Z', now)).toBe('30 min ago')
    expect(timeAgo('2026-12-28T09:00:00Z', now)).toBe('3 h ago')
    expect(timeAgo('2026-12-25T12:00:00Z', now)).toBe('3 d ago')
  })
  it('never shows a negative age and survives bad input', () => {
    expect(timeAgo('2026-12-28T12:05:00Z', now)).toBe('just now')
    expect(timeAgo('nope', now)).toBe('unknown')
  })
})

describe('misc helpers', () => {
  it('formats money and reasons', () => {
    expect(formatMoney(12.5)).toBe('$12.50')
    expect(reasonLabel('both')).toBe('Low stock + target price hit')
    expect(reasonLabel('mystery')).toBe('Needs restock')
  })
  it('only allows http(s) buy links', () => {
    expect(safeUrl('https://www.coles.com.au/search?q=oats')).toContain('coles.com.au')
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('')).toBeNull()
    expect(safeUrl(null)).toBeNull()
  })
})
