import { requireIdentity } from '../cursor/identity.ts'

/**
 * Every /api route reads or writes the shared stock database, so the caller
 * must be the signed-in viewer the host already admitted. Preview traffic is
 * refused so it cannot read or change the production database.
 * Returns the viewer, or a Response to send back.
 */
export async function requireViewer(request) {
  const identity = await requireIdentity(request)
  if (identity instanceof Response) return identity
  if (identity.stage === 'preview') {
    return new Response(JSON.stringify({ ok: false, error: 'preview_isolated' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
  }
  return identity
}
