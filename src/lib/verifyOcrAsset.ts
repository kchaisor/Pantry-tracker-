import hashes from './ocrAssetHashes.json'

const expected = hashes as Record<string, string>

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function fetchVerifiedOcrAsset(url: string, relativePath: string): Promise<ArrayBuffer> {
  const hash = expected[relativePath]
  if (!hash) throw new Error(`Missing OCR hash for ${relativePath}`)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load ${relativePath}`)
  const buffer = await response.arrayBuffer()
  const actual = await sha256Hex(buffer)
  if (actual !== hash) throw new Error(`OCR asset hash mismatch for ${relativePath}`)
  return buffer
}
