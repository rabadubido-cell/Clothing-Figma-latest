import { beforeEach, describe, expect, it, vi } from 'vitest'

const { begin, createSupabaseAdminClient, getCurrentUser } = vi.hoisted(() => ({
  begin: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
  getCurrentUser: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  sql: Object.assign(vi.fn(), { begin }),
}))
vi.mock('@/lib/supabase', () => ({ createSupabaseAdminClient }))
vi.mock('@/backend/auth/session', () => ({ getCurrentUser }))

import { DELETE, POST } from './route'

const manager = {
  id: 'staff-1',
  authId: 'auth-1',
  name: 'Test Manager',
  email: 'manager@example.test',
  role: 'manager',
  status: 'active',
}

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])
const avif = Uint8Array.from([
  0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0x00, 0x00, 0x00, 0x00,
])

function request(files: File[], replaceGallery = false) {
  const formData = new FormData()
  formData.set('variantId', '41')
  formData.set('replaceGallery', String(replaceGallery))
  files.forEach((file) => formData.append('images', file))
  return new Request('http://localhost/api/app/variant-images', {
    method: 'POST',
    body: formData,
  })
}

function setupTransaction(resultFor: (query: string) => unknown[]) {
  const statements: string[] = []
  const tx = vi.fn(async (strings: TemplateStringsArray) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim()
    statements.push(query)
    return resultFor(query)
  })
  begin.mockImplementation(async (callback: (transaction: never) => Promise<unknown>) =>
    callback(tx as never),
  )
  return { statements, tx }
}

function createBucket() {
  const bucket = {
    getPublicUrl: vi.fn((path: string) => ({
      data: { publicUrl: `https://storage.example.test/product-images/${path}` },
    })),
    remove: vi.fn().mockResolvedValue({ error: null }),
    upload: vi.fn().mockResolvedValue({ error: null }),
  }
  createSupabaseAdminClient.mockReturnValue({
    storage: { from: vi.fn(() => bucket) },
  })
  return bucket
}

describe('variant image uploads', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentUser.mockResolvedValue(manager)
  })

  it('stores image files for the selected variant without persisting a URL', async () => {
    const { statements, tx } = setupTransaction((query) => {
      if (query.includes('from public.product_variants')) {
        return [
          {
            variant_id: 41,
            product_id: 7,
            sku: 'TL-7-41-M-BLACK',
            color: 'Black',
            size: 'M',
            product_name: 'Everyday Tee',
          },
        ]
      }
      if (query.includes('from public.product_images')) return []
      if (query.startsWith('insert into public.product_images')) {
        return [{ product_image_id: 31 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })
    const bucket = createBucket()

    const response = await POST(request([new File([png], 'shirt.png', { type: 'image/png' })]))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result.images).toEqual([
      {
        id: '31',
        url: expect.stringContaining('/41/'),
        altText: 'Everyday Tee Black size M photo 1',
        sortOrder: 0,
      },
    ])
    expect(bucket.upload).toHaveBeenCalledOnce()
    expect(statements.some((query) => query.includes('public_url'))).toBe(false)
    expect(tx).toHaveBeenCalledTimes(3)
  })

  it('accepts AVIF file signatures', async () => {
    setupTransaction((query) => {
      if (query.includes('from public.product_variants')) {
        return [
          {
            variant_id: 41,
            product_id: 7,
            sku: 'TL-7-41-M-BLACK',
            color: 'Black',
            size: 'M',
            product_name: 'Everyday Tee',
          },
        ]
      }
      if (query.includes('from public.product_images')) return []
      if (query.startsWith('insert into public.product_images')) {
        return [{ product_image_id: 32 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })
    const bucket = createBucket()

    const response = await POST(request([new File([avif], 'shirt.avif', { type: 'image/avif' })]))

    expect(response.status).toBe(200)
    expect(bucket.upload).toHaveBeenCalledOnce()
  })

  it('accepts JPEG signatures', async () => {
    setupTransaction((query) => {
      if (query.includes('from public.product_variants')) {
        return [
          {
            variant_id: 41,
            product_id: 7,
            sku: 'TL-7-41-M-BLACK',
            color: 'Black',
            size: 'M',
            product_name: 'Everyday Tee',
          },
        ]
      }
      if (query.includes('from public.product_images')) return []
      if (query.startsWith('insert into public.product_images')) {
        return [{ product_image_id: 34 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })
    const bucket = createBucket()

    const response = await POST(request([new File([jpeg], 'shirt.jpg', { type: 'image/jpeg' })]))

    expect(response.status).toBe(200)
    expect(bucket.upload).toHaveBeenCalledOnce()
  })

  it('replaces variant photos and removes old storage objects after commit', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.includes('from public.product_variants')) {
        return [
          {
            variant_id: 41,
            product_id: 7,
            sku: 'TL-7-41-M-BLACK',
            color: 'Black',
            size: 'M',
            product_name: 'Everyday Tee',
          },
        ]
      }
      if (query.startsWith('select storage_path')) return [{ storage_path: '41/old.png' }]
      if (query.startsWith('insert into public.product_images')) {
        return [{ product_image_id: 33 }]
      }
      return []
    })
    const bucket = createBucket()

    const response = await POST(
      request([new File([png], 'shirt.png', { type: 'image/png' })], true),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result.images[0].id).toBe('33')
    expect(statements.some((query) => query.startsWith('delete from public.product_images'))).toBe(
      true,
    )
    expect(bucket.remove).toHaveBeenCalledWith(['41/old.png'])
  })

  it('rejects invalid file contents and galleries above five images', async () => {
    const invalidImage = new File(['not a png'], 'shirt.png', { type: 'image/png' })
    const invalidResponse = await POST(request([invalidImage]))
    expect(invalidResponse.status).toBe(400)
    expect(createSupabaseAdminClient).not.toHaveBeenCalled()

    const mismatchedImage = new File([png], 'shirt.avif', { type: 'image/avif' })
    expect((await POST(request([mismatchedImage]))).status).toBe(400)
    expect(createSupabaseAdminClient).not.toHaveBeenCalled()

    setupTransaction((query) => {
      if (query.includes('from public.product_variants')) {
        return [
          {
            variant_id: 41,
            product_id: 7,
            sku: 'TL-7-41-M-BLACK',
            color: 'Black',
            size: 'M',
            product_name: 'Everyday Tee',
          },
        ]
      }
      if (query.includes('from public.product_images')) {
        return Array.from({ length: 4 }, () => ({ storage_path: '41/existing.png' }))
      }
      throw new Error(`Unexpected query: ${query}`)
    })
    createBucket()

    const tooManyResponse = await POST(
      request([
        new File([png], 'one.png', { type: 'image/png' }),
        new File([avif], 'two.avif', { type: 'image/avif' }),
      ]),
    )

    expect(tooManyResponse.status).toBe(400)
  })

  it('cleans up uploaded files when database writes fail', async () => {
    setupTransaction((query) => {
      if (query.includes('from public.product_variants')) {
        return [
          {
            variant_id: 41,
            product_id: 7,
            sku: 'TL-7-41-M-BLACK',
            color: 'Black',
            size: 'M',
            product_name: 'Everyday Tee',
          },
        ]
      }
      if (query.includes('from public.product_images')) return []
      if (query.startsWith('insert into public.product_images')) {
        throw new Error('Database write failed')
      }
      throw new Error(`Unexpected query: ${query}`)
    })
    const bucket = createBucket()

    const response = await POST(request([new File([png], 'shirt.png', { type: 'image/png' })]))

    expect(response.status).toBe(500)
    expect(bucket.remove).toHaveBeenCalledWith([expect.stringMatching(/^41\//)])
  })

  it('removes one image record and its storage file', async () => {
    setupTransaction((query) => {
      if (query.startsWith('select variant_id')) return [{ variant_id: 41 }]
      if (query.startsWith('select storage_path')) return [{ storage_path: '41/old.png' }]
      return []
    })
    const bucket = createBucket()
    const response = await DELETE(
      new Request('http://localhost/api/app/variant-images', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageId: '31', variantId: '41' }),
      }),
    )

    expect(response.status).toBe(200)
    expect(bucket.remove).toHaveBeenCalledWith(['41/old.png'])
  })

  it('denies staff without product-management access', async () => {
    getCurrentUser.mockResolvedValue({ ...manager, role: 'sales' })

    const response = await POST(request([new File([png], 'shirt.png', { type: 'image/png' })]))

    expect(response.status).toBe(403)
    expect(createSupabaseAdminClient).not.toHaveBeenCalled()
  })
})
