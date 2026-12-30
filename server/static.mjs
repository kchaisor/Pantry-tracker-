import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
}

export async function serveDist(pathname) {
  const root = join(process.cwd(), 'dist')
  const requested = pathname === '/' ? '/index.html' : pathname
  const relative = normalize(requested).replace(/^(\.\.(\/|\\|$))+/, '')
  const filePath = join(root, relative)
  if (!filePath.startsWith(root)) return null
  try {
    const body = await readFile(filePath)
    const type = MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream'
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' },
    })
  } catch {
    if (extname(requested)) return null
    try {
      const html = await readFile(join(root, 'index.html'))
      return new Response(html, {
        status: 200,
        headers: { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' },
      })
    } catch {
      return null
    }
  }
}
