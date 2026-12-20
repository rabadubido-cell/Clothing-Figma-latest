import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { begin } = vi.hoisted(() => ({ begin: vi.fn() }))

vi.mock('@/lib/db', () => ({
  sql: Object.assign(vi.fn(), { begin, json: (value: unknown) => value }),
}))

import { POST } from '@/app/(frontend)/api/integrations/webhooks/[provider]/route'

const secret = 'test-webhook-secret'

function currentTimestamp(offsetSeconds = 0) {
  return String(Math.floor(Date.now() / 1000) + offsetSeconds)
}

function signedRequest(
  body: Record<string, unknown>,
  options: { timestamp?: string | null; signature?: string | null } = {},
) {
  const raw = JSON.stringify(body)
  const timestamp = options.timestamp === undefined ? currentTimestamp() : options.timestamp
  const signature =
    options.signature === undefined
      ? timestamp
        ? validSignature(raw, timestamp)
        : null
      : options.signature
  return new Request('http://localhost/api/integrations/webhooks/payment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(timestamp === null ? {} : { 'x-threadline-timestamp': timestamp }),
      ...(signature === null ? {} : { 'x-threadline-signature': signature }),
    },
    body: raw,
  })
}

function validSignature(raw: string, timestamp: string) {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex')}`
}

function context(provider = 'payment') {
  return { params: Promise.resolve({ provider }) }
}

describe('integration webhook route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.PAYMENT_WEBHOOK_SECRET = secret
    delete process.env.WEBHOOK_TOLERANCE_SECONDS
  })

  it('rejects an unknown provider', async () => {
    const response = await POST(signedRequest({}), context('unknown'))
    expect(response.status).toBe(404)
    expect(begin).not.toHaveBeenCalled()
  })

  it('rejects a missing or stale timestamp before touching the database', async () => {
    const body = { externalEventId: 'evt-1', eventType: 'payment.paid' }
    const missing = await POST(signedRequest(body, { timestamp: null }), context())
    expect(missing.status).toBe(401)

    const stale = await POST(
      signedRequest(body, { timestamp: currentTimestamp(-600) }),
      context(),
    )
    expect(stale.status).toBe(401)
    expect(begin).not.toHaveBeenCalled()
  })

  it('rejects a missing or invalid signature before touching the database', async () => {
    const body = { externalEventId: 'evt-1', eventType: 'payment.paid' }
    const missing = await POST(signedRequest(body, { signature: null }), context())
    expect(missing.status).toBe(401)

    const invalid = await POST(signedRequest(body, { signature: 'sha256=deadbeef' }), context())
    expect(invalid.status).toBe(401)
    expect(begin).not.toHaveBeenCalled()
  })

  it('deduplicates an already recorded provider event', async () => {
    const body = { externalEventId: 'evt-1', eventType: 'payment.paid' }
    const tx = vi.fn(async () => [])
    begin.mockImplementation(async (callback: (transaction: never) => Promise<unknown>) =>
      callback(tx as never),
    )

    const response = await POST(signedRequest(body), context())
    const result = await response.json()

    expect(response.status).toBe(200)
    expect(result).toMatchObject({ ok: true, duplicate: true, status: 'processed' })
    expect(tx).toHaveBeenCalledTimes(2)
  })

  it('marks a matching payment transaction as paid and records attempts', async () => {
    const body = {
      externalEventId: 'evt-2',
      eventType: 'payment.paid',
      providerPaymentId: 'PAY-1',
    }
    const statements: string[] = []
    const tx = vi.fn(async (strings: TemplateStringsArray) => {
      const query = strings.join(' ').replace(/\s+/g, ' ').trim()
      statements.push(query)
      if (query.startsWith('insert into public.integration_webhook_events')) {
        return [{ event_id: 7 }]
      }
      if (query.startsWith('update public.payment_transactions')) {
        return [{ payment_id: 3, order_id: 12 }]
      }
      return []
    })
    begin.mockImplementation(async (callback: (transaction: never) => Promise<unknown>) =>
      callback(tx as never),
    )

    const response = await POST(signedRequest(body), context())
    const result = await response.json()

    expect(response.status).toBe(200)
    expect(result).toMatchObject({ ok: true, duplicate: false, status: 'processed' })
    expect(
      statements.some((query) =>
        query.startsWith('update public.customer_orders set payment_status'),
      ),
    ).toBe(true)
    const processed = statements.find(
      (query) =>
        query.startsWith('update public.integration_webhook_events') &&
        query.includes("status = 'processed'"),
    )
    expect(processed).toContain('attempts = attempts + 1')
  })
})
