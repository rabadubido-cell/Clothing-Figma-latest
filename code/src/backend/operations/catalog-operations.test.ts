import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getCurrentUser, getPayloadClient } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getPayloadClient: vi.fn(),
}))

vi.mock('@/backend/auth/session', () => ({ getCurrentUser }))
vi.mock('@/lib/payload', () => ({ getPayloadClient }))

import { handleOperation } from './handle-operation'

const user = {
  collection: 'users',
  id: 'user-1',
  name: 'Inventory User',
  role: 'inventory',
}

function basePayload() {
  return {
    create: vi.fn(),
    db: {
      beginTransaction: vi.fn().mockResolvedValue('tx-1'),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      rollbackTransaction: vi.fn().mockResolvedValue(undefined),
    },
    find: vi.fn().mockResolvedValue({ docs: [] }),
    findByID: vi.fn(),
    update: vi.fn(),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  getCurrentUser.mockResolvedValue(user)
})

describe('catalog operations', () => {
  it('creates a product with authenticated Payload access and allowlisted fields', async () => {
    const payload = basePayload()
    payload.findByID.mockResolvedValue({ id: 'category-1', name: 'Tops' })
    payload.create.mockResolvedValue({
      id: 'product-1',
      name: 'Heavyweight Tee',
      styleCode: 'HWT-CORE',
    })
    getPayloadClient.mockResolvedValue(payload)

    const response = await handleOperation(
      new Request('http://localhost/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-product',
          categoryId: 'category-1',
          description: '240gsm cotton jersey',
          name: 'Heavyweight Tee',
          season: 'Core',
          styleCode: 'hwt-core',
          unexpected: 'ignored',
        }),
      }),
    )

    expect(response.status).toBe(200)
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'products',
        data: {
          active: true,
          category: 'category-1',
          description: '240gsm cotton jersey',
          name: 'Heavyweight Tee',
          primarySupplier: undefined,
          season: 'Core',
          styleCode: 'HWT-CORE',
        },
        overrideAccess: false,
        user,
      }),
    )
    expect(payload.db.commitTransaction).toHaveBeenCalledWith('tx-1')
  })

  it('creates one size/color variant and records opening stock only for that SKU', async () => {
    const payload = basePayload()
    payload.findByID.mockResolvedValue({ active: true, id: 'product-1', name: 'Heavyweight Tee' })
    payload.create.mockImplementation(({ collection }: { collection: string }) =>
      collection === 'variants'
        ? Promise.resolve({ id: 'variant-1', sku: 'HWT-M-BLK' })
        : Promise.resolve({ id: 'transaction-1' }),
    )
    payload.update.mockResolvedValue({ id: 'variant-1', quantityOnHand: 12 })
    getPayloadClient.mockResolvedValue(payload)

    const response = await handleOperation(
      new Request('http://localhost/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-variant',
          color: 'Black',
          cost: 11,
          openingStock: 12,
          price: 28,
          productId: 'product-1',
          reorderPoint: 5,
          safetyStock: 3,
          size: 'M',
          sku: 'hwt-m-blk',
        }),
      }),
    )

    expect(response.status).toBe(200)
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'variants',
        data: expect.objectContaining({
          color: 'Black',
          product: 'product-1',
          quantityOnHand: 0,
          size: 'M',
          sku: 'HWT-M-BLK',
        }),
        overrideAccess: false,
        user,
      }),
    )
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'variants',
        context: { inventoryEvent: true },
        data: { quantityOnHand: 12 },
        id: 'variant-1',
        overrideAccess: false,
        user,
      }),
    )
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'inventory-transactions',
        context: { inventoryEvent: true },
        data: expect.objectContaining({
          balanceAfter: 12,
          quantity: 12,
          type: 'adjustment',
          variant: 'variant-1',
        }),
        overrideAccess: false,
        user,
      }),
    )
  })
})
