/** Canonical storage for millilitres (legacy rows may use `mL`). */
export function normalizeUnit(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return 'pcs'
  if (/^ml$/i.test(trimmed)) return 'ml'
  return trimmed
}

export function unitLabel(unit: string): string {
  if (unit === 'ml') return 'mL'
  return unit
}
