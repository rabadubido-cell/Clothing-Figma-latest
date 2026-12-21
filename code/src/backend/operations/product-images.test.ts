import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getCurrentUser, getPayloadClient } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getPayloadClient: vi.fn(),
}))

vi.mock('@/backend/auth/session', () => ({ getCurrentUser }))
vi.mock('@/lib/payload', () => ({ getPayloadClient }))

import { removeProductImage, uploadProductImage } from './product-images'

const user = {
  collection: 'users',
  id: 'user-1',
  name: 'Inventory User',
  role: 'inventory',
}

function payloadMock(productImages: unknown[] = []) {
  return {
    create: vi.fn().mockResolvedValue({
      alt: 'Ribbed tee front',
      id: 'media-2',
      url: '/api/media/file/ribbed-tee.jpg',
    }),
    db: {
      beginTransaction: vi.fn().mockResolvedValue('tx-1'),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      rollbackTransaction: vi.fn().mockResolvedValue(undefined),
    },
    findByID: vi.fn().mockResolvedValue({
      id: 'product-1',
      images: productImages,
      name: 'Ribbed Tee',
    }),
    update: vi.fn().mockResolvedValue({ id: 'product-1' }),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  getCurrentUser.mockResolvedValue(user)
})

describe('product image operations', () => {
  it('rejects unauthenticated uploads before parsing or loading Payload', async () => {
    getCurrentUser.mockResolvedValue(null)

    const response = await uploadProductImage(
      new Request('http://localhost/api/app/product-images', { method: 'POST' }),
    )

    expect(response.status).toBe(401)
    expect(getPayloadClient).not.toHaveBeenCalled()
  })

  it('uploads an image and appends it to the selected product with user access enforced', async () => {
    const payload = payloadMock(['media-1'])
    getPayloadClient.mockResolvedValue(payload)
    const form = new FormData()
    form.set('productId', 'product-1')
    form.set('alt', 'Ribbed tee front')
    form.set('file', new File(['image bytes'], 'ribbed-tee.jpg', { type: 'image/jpeg' }))

    const response = await uploadProductImage(
      new Request('http://localhost/api/app/product-images', { method: 'POST', body: form }),
    )

    expect(response.status).toBe(200)
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'media',
        data: { alt: 'Ribbed tee front' },
        overrideAccess: false,
        user,
      }),
    )
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'products',
        data: { images: ['media-1', 'media-2'] },
        id: 'product-1',
        overrideAccess: false,
        user,
      }),
    )
    expect(payload.db.commitTransaction).toHaveBeenCalledWith('tx-1')
  })

  it('detaches a product image without deleting the media document', async () => {
    const payload = payloadMock([{ id: 'media-1' }, { id: 'media-2' }])
    getPayloadClient.mockResolvedValue(payload)

    const response = await removeProductImage(
      new Request('http://localhost/api/app/product-images', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: 'product-1', imageId: 'media-1' }),
      }),
    )

    expect(response.status).toBe(200)
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'products',
        data: { images: ['media-2'] },
        id: 'product-1',
        overrideAccess: false,
      }),
    )
    expect(payload).not.toHaveProperty('delete')
  })

  it('rejects staff roles that cannot manage the catalog before loading Payload', async () => {
    getCurrentUser.mockResolvedValue({ ...user, role: 'sales' })
    const form = new FormData()
    form.set('productId', 'product-1')
    form.set('alt', 'Ribbed tee')
    form.set('file', new File(['image bytes'], 'tee.jpg', { type: 'image/jpeg' }))

    const response = await uploadProductImage(
      new Request('http://localhost/api/app/product-images', { method: 'POST', body: form }),
    )

    expect(response.status).toBe(403)
    expect(getPayloadClient).not.toHaveBeenCalled()
  })

  it('rejects non-image uploads before creating media', async () => {
    const payload = payloadMock()
    getPayloadClient.mockResolvedValue(payload)
    const form = new FormData()
    form.set('productId', 'product-1')
    form.set('alt', 'Not an image')
    form.set('file', new File(['plain text'], 'notes.txt', { type: 'text/plain' }))

    const response = await uploadProductImage(
      new Request('http://localhost/api/app/product-images', { method: 'POST', body: form }),
    )

    expect(response.status).toBe(400)
    expect(payload.create).not.toHaveBeenCalled()
    expect(payload.db.rollbackTransaction).toHaveBeenCalledWith('tx-1')
  })
})
