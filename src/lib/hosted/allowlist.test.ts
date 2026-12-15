import { describe, expect, it } from 'vitest'
import {
  ALLOWLIST_PLACEHOLDER,
  accessForEmail,
  authorizeViewer,
  parseAllowlist,
} from './allowlist.ts'

describe('pantry allowlist', () => {
  it('ignores placeholders and blank tokens', () => {
    expect(parseAllowlist(ALLOWLIST_PLACEHOLDER)).toEqual([])
    expect(parseAllowlist('  , REPLACE_WITH_KELVIN_EMAIL , kelvin@example.com ')).toEqual([
      'kelvin@example.com',
    ])
  })

  it('allows only listed emails, case-insensitively', () => {
    const list = parseAllowlist('Kelvin@Example.com, emily@example.com')
    expect(accessForEmail('kelvin@example.com', list)).toBe('ok')
    expect(accessForEmail('EMILY@example.com', list)).toBe('ok')
    expect(accessForEmail('someone@example.com', list)).toBe('forbidden')
    expect(accessForEmail('', list)).toBe('signed-out')
    expect(accessForEmail(null, list)).toBe('signed-out')
  })

  it('refuses everyone when the allowlist is unset', () => {
    expect(authorizeViewer({ email: 'kelvin@example.com', name: 'Kelvin' }, undefined)).toBe(
      'forbidden',
    )
    expect(authorizeViewer({ email: 'kelvin@example.com', name: 'Kelvin' }, ALLOWLIST_PLACEHOLDER)).toBe(
      'forbidden',
    )
  })

  it('treats a missing viewer as signed out and an empty email as forbidden', () => {
    const raw = 'kelvin@example.com,emily@example.com'
    expect(authorizeViewer(null, raw)).toBe('signed-out')
    expect(authorizeViewer({ email: '  ', name: '' }, raw)).toBe('forbidden')
    expect(authorizeViewer({ email: 'emily@example.com', name: 'Emily' }, raw)).toBe('ok')
  })
})
