import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getCurrentCustomer, sql } = vi.hoisted(() => ({
  getCurrentCustomer: vi.fn(),
  sql: vi.fn(),
}))

vi.mock('@/backend/storefront/data', () => ({ getCurrentCustomer }))
vi.mock('@/lib/db', () => ({ sql }))

import { PATCH } from './profile/route'

function request(body: unknown) {
  return new Request('http://localhost/api/customer/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('customer profile route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentCustomer.mockResolvedValue({
      authId: 'verified-customer-1',
      email: 'customer@example.test',
      fullName: 'Before',
      phone: '09123456789',
    })
  })

  it('allows only a validated display name and phone update', async () => {
    sql.mockResolvedValue([{ full_name: 'After', phone: '+639123456789' }])

    const response = await PATCH(
      request({ fullName: ' After ', phone: ' +639123456789 ' }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      ok: true,
      result: { fullName: 'After', phone: '+639123456789' },
    })
    expect(sql.mock.calls[0][0].join(' ')).toContain('update public.customer_profiles')
    expect(sql.mock.calls[0]).toContain('verified-customer-1')
  })

  it('rejects attempts to edit account credentials or other profile fields', async () => {
    const response = await PATCH(
      request({ fullName: 'After', phone: '09123456789', email: 'new@example.test' }),
    )

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      error: {
        code: 'validation_error',
        fields: { form: expect.stringContaining('Only your display name and phone') },
      },
    })
    expect(sql).not.toHaveBeenCalled()
  })

  it('requires an authenticated verified customer', async () => {
    getCurrentCustomer.mockResolvedValue(null)

    const response = await PATCH(request({ fullName: 'After', phone: '09123456789' }))

    expect(response.status).toBe(401)
    expect(sql).not.toHaveBeenCalled()
  })
})
