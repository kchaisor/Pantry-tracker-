import { handleApi } from '../../../server/app.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handle(request) {
  const response = await handleApi(request)
  return response ?? new Response('Not found', { status: 404 })
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const DELETE = handle
export const PATCH = handle
