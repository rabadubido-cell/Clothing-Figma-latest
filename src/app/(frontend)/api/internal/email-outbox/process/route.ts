import { createHash, timingSafeEqual } from 'node:crypto'
import { sql } from '@/lib/db'
import { processEmailOutboxBatch } from '@/backend/integrations/email-outbox'

export const dynamic = 'force-dynamic'

function validWorkerSecret(request: Request, secret: string) {
  const authorization = request.headers.get('authorization')
  const provided = authorization?.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!provided) return false
  const expectedDigest = createHash('sha256').update(secret).digest()
  const providedDigest = createHash('sha256').update(provided).digest()
  return timingSafeEqual(expectedDigest, providedDigest)
}

export async function POST(request: Request) {
  const secret = process.env.INTERNAL_WORKER_SECRET?.trim()
  if (!secret) {
    return Response.json({ error: 'Internal worker is not configured.' }, { status: 503 })
  }
  if (!validWorkerSecret(request, secret)) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401 })
  }

  try {
    const result = await sql.begin((tx) => processEmailOutboxBatch(tx))
    return Response.json({ ok: true, result })
  } catch (error) {
    console.error('Email outbox worker failed:', error)
    return Response.json({ error: 'Unable to process the email outbox.' }, { status: 500 })
  }
}
