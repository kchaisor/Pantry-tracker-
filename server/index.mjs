import { createServer } from 'node:http'
import { bodyExceedsLimit } from '../src/lib/hosted/requestLimit.ts'
import { ensureReady, handleApi } from './app.mjs'
import { serveDist } from './static.mjs'

const port = Number(process.env.PORT || 3000)
const host = '0.0.0.0'

const server = createServer(async (req, res) => {
  try {
    const request = await requestFromNode(req)
    const api = await handleApi(request)
    const response = api ?? (request.method === 'GET' ? await serveDist(new URL(request.url).pathname) : null)
    if (!response) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not found')
      return
    }
    await writeResponse(res, response)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Server error'
    const status = message === 'Request is too large' ? 413 : 500
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(message)
  }
})

await ensureReady()

server.listen(port, host, () => {
  console.log(`pantry test server http://${host}:${port}`)
})

async function requestFromNode(req) {
  const hostHeader = req.headers.host || `127.0.0.1:${port}`
  const url = `http://${hostHeader}${req.url || '/'}`
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (value == null) continue
    headers.set(key, Array.isArray(value) ? value.join(', ') : value)
  }
  const method = req.method || 'GET'
  const init = { method, headers }
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = await readBody(req)
    init.duplex = 'half'
  }
  return new Request(url, init)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (bodyExceedsLimit(size)) {
        req.destroy()
        reject(new Error('Request is too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

async function writeResponse(res, response) {
  const headers = {}
  response.headers.forEach((value, key) => {
    headers[key] = value
  })
  res.writeHead(response.status, headers)
  const buffer = Buffer.from(await response.arrayBuffer())
  res.end(buffer)
}
