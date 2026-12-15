import type { HostedViewer, PantryAccess } from './types.ts'

export const ALLOWLIST_ENV = 'PANTRY_ALLOWLIST'

/** Comma-separated placeholder. Replace each token with a real Grok Build email. */
export const ALLOWLIST_PLACEHOLDER = 'REPLACE_WITH_KELVIN_EMAIL,REPLACE_WITH_EMILY_EMAIL'

const PLACEHOLDER = /^replace_with_/i

export function parseAllowlist(raw: string | undefined | null): string[] {
  if (!raw) return []
  const seen = new Set<string>()
  for (const part of raw.split(',')) {
    const email = part.trim().toLowerCase()
    if (!email || !email.includes('@') || PLACEHOLDER.test(email)) continue
    seen.add(email)
  }
  return [...seen]
}

export function accessForEmail(
  email: string | undefined | null,
  allowlist: readonly string[],
): PantryAccess {
  const normalized = (email ?? '').trim().toLowerCase()
  if (!normalized) return 'signed-out'
  return allowlist.includes(normalized) ? 'ok' : 'forbidden'
}

/** `viewer` null means no signed-in person. An empty email is signed in but not allowlisted. */
export function authorizeViewer(
  viewer: HostedViewer | null,
  allowlistRaw: string | undefined | null,
): PantryAccess {
  if (!viewer) return 'signed-out'
  const access = accessForEmail(viewer.email, parseAllowlist(allowlistRaw))
  return access === 'ok' ? 'ok' : 'forbidden'
}
