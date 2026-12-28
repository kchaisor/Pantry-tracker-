import { bodyExceedsLimit } from '../src/lib/hosted/requestLimit.ts'

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

// Resolves { tooLarge: true } past the 1 MB limit, otherwise { value } where
// value is null when the body is missing or not valid JSON.
export async function readJson(request) {
  const declared = Number(request.headers.get('content-length') || '')
  if (Number.isFinite(declared) && bodyExceedsLimit(declared)) return { tooLarge: true }
  try {
    const buffer = await request.arrayBuffer()
    if (bodyExceedsLimit(buffer.byteLength)) return { tooLarge: true }
    return { value: JSON.parse(new TextDecoder().decode(buffer)) }
  } catch {
    return { value: null }
  }
}
