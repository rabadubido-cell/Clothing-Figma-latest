import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { begin } = vi.hoisted(() => ({ begin: vi.fn() }))

vi.mock('@/lib/db', () => ({
  sql: Object.assign(vi.fn(), { begin, json: (value: unknown) => value }),
}))

import { POST } from '@/app/(frontend)/api/internal/email-outbox/process/route'

function request(authorization?: string) {
  return new Request('http://localhost/api/internal/email-outbox/process', {
    method: 'POST',
    headers: authorization ? { authorization } : undefined,
  })
}

describe('internal email outbox worker route', () => {
  const previous = process.env.INTERNAL_WORKER_SECRET

  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.INTERNAL_WORKER_SECRET
  })

  afterEach(() => {
    if (previous === undefined) delete process.env.INTERNAL_WORKER_SECRET
    else process.env.INTERNAL_WORKER_SECRET = previous
  })

  it('returns 503 when the worker secret is not configured', async () => {
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect(begin).not.toHaveBeenCalled()
  })

  it('rejects missing or invalid worker credentials', async () => {
    process.env.INTERNAL_WORKER_SECRET = 'worker-secret'
    expect((await POST(request())).status).toBe(401)
    expect((await POST(request('Bearer wrong'))).status).toBe(401)
    expect(begin).not.toHaveBeenCalled()
  })

  it('processes a batch when authorized', async () => {
    process.env.INTERNAL_WORKER_SECRET = 'worker-secret'
    const tx = vi.fn(async () => [])
    begin.mockImplementation(async (callback: (transaction: never) => Promise<unknown>) =>
      callback(tx as never),
    )

    const response = await POST(request('Bearer worker-secret'))
    const result = await response.json()

    expect(response.status).toBe(200)
    expect(result).toEqual({
      ok: true,
      result: { processed: 0, simulated: 0, sent: 0, failed: 0 },
    })
    expect(tx).toHaveBeenCalledTimes(1)
  })
})
