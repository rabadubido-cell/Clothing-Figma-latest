import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getCurrentCustomer, sql } = vi.hoisted(() => ({
  getCurrentCustomer: vi.fn(),
  sql: vi.fn(),
}))

vi.mock('@/backend/storefront/data', () => ({ getCurrentCustomer }))
vi.mock('@/lib/db', () => ({ sql }))

import { DELETE, GET, POST } from './wishlist/route'

function request(body: unknown) {
  return new Request('http://localhost/api/customer/wishlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('customer wishlist route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentCustomer.mockResolvedValue({
      authId: 'verified-customer-1',
      email: 'customer@example.test',
      fullName: 'Customer',
      phone: '09123456789',
    })
  })

  it('returns only the signed-in customer’s saved product ids', async () => {
    sql.mockResolvedValue([{ product_id: 7 }, { product_id: 8 }])

    const response = await GET()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      ok: true,
      result: { verified: true, productIds: ['7', '8'] },
    })
    expect(sql.mock.calls[0]).toContain('verified-customer-1')
  })

  it('returns an empty public wishlist state for visitors without a verified customer session', async () => {
    getCurrentCustomer.mockResolvedValue(null)

    const response = await GET()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      ok: true,
      result: { verified: false, productIds: [] },
    })
    expect(sql).not.toHaveBeenCalled()
  })

  it('saves an eligible product id idempotently for the customer', async () => {
    sql.mockResolvedValueOnce([{ product_id: 7 }]).mockResolvedValueOnce([])

    const response = await POST(request({ productId: '7' }))

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      ok: true,
      result: { productId: '7', saved: true },
    })
    expect(sql.mock.calls[1]).toContain('verified-customer-1')
  })

  it('rejects a write when the customer is not authenticated', async () => {
    getCurrentCustomer.mockResolvedValue(null)

    const response = await POST(request({ productId: '7' }))

    expect(response.status).toBe(401)
    expect(sql).not.toHaveBeenCalled()
  })

  it('removes only the requested product from the customer’s own wishlist', async () => {
    sql.mockResolvedValue([])

    const response = await DELETE(request({ productId: 7 }))

    expect(response.status).toBe(200)
    expect(sql.mock.calls[0].join(' ')).toContain('delete from public.customer_wishlists')
    expect(sql.mock.calls[0]).toContain('verified-customer-1')
  })
})
