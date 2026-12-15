import { serveDist } from '../../server/static.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_request, context) {
  const params = await context.params
  const parts = params.path ?? []
  const pathname = `/${parts.map((part) => encodeURIComponent(part)).join('/')}`.replace(/\/$/, '') || '/'
  const response = await serveDist(decodeURIComponent(pathname))
  return response ?? new Response('Not found', { status: 404 })
}
