import type { PayloadRequest } from 'payload'
import { getCurrentUser } from '@/backend/auth/session'
import { getPayloadClient } from '@/lib/payload'
import { BusinessRuleError, requireRole } from '@/domain/inventory/rules'

const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_PRODUCT_IMAGES = 8

const relationID = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : value && typeof value === 'object' && 'id' in value
      ? String(value.id)
      : ''

const requiredText = (value: FormDataEntryValue | null, label: string) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BusinessRuleError(`Enter ${label}.`)
  }
  return value.trim()
}

const jsonText = (input: Record<string, unknown>, field: string, label: string) => {
  const value = input[field]
  if (typeof value !== 'string' || !value.trim()) {
    throw new BusinessRuleError(`Enter ${label}.`)
  }
  return value.trim()
}

async function withProductImageTransaction(
  operation: (
    payload: Awaited<ReturnType<typeof getPayloadClient>>,
    req: PayloadRequest,
    user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  ) => Promise<unknown>,
) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401 })

  try {
    requireRole(user.role, ['administrator', 'inventory', 'manager'])
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'You cannot manage product images.' },
      { status: 403 },
    )
  }

  const payload = await getPayloadClient()
  const transactionID = await payload.db.beginTransaction()
  const req = {
    ...(transactionID ? { transactionID } : {}),
    context: { productImageEvent: true },
    user,
  } as unknown as PayloadRequest

  try {
    const result = await operation(payload, req, user)
    if (transactionID) await payload.db.commitTransaction(transactionID)
    return Response.json({ ok: true, result })
  } catch (error) {
    if (transactionID) await payload.db.rollbackTransaction(transactionID)
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    return Response.json(
      { error: 'Unable to update product images. No changes were saved.' },
      { status: 500 },
    )
  }
}

export async function uploadProductImage(request: Request) {
  return withProductImageTransaction(async (payload, req, user) => {
    const form = await request.formData().catch(() => null)
    if (!form) throw new BusinessRuleError('Choose an image to upload.')
    const productId = requiredText(form.get('productId'), 'a product')
    const alt = requiredText(form.get('alt'), 'image description')
    const file = form.get('file')
    if (!(file instanceof File) || file.size === 0) {
      throw new BusinessRuleError('Choose an image to upload.')
    }
    if (!file.type.startsWith('image/')) {
      throw new BusinessRuleError('Product media must be an image.')
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new BusinessRuleError('Product images must be 8 MB or smaller.')
    }

    const product = await payload.findByID({
      collection: 'products',
      id: productId,
      depth: 0,
      overrideAccess: false,
      req,
      user,
    })
    const imageIds = (product.images ?? []).map(relationID).filter(Boolean)
    if (imageIds.length >= MAX_PRODUCT_IMAGES) {
      throw new BusinessRuleError(`A product can have up to ${MAX_PRODUCT_IMAGES} images.`)
    }

    const media = await payload.create({
      collection: 'media',
      data: { alt },
      file: {
        data: Buffer.from(await file.arrayBuffer()),
        mimetype: file.type,
        name: file.name,
        size: file.size,
      },
      overrideAccess: false,
      req,
      user,
    })
    await payload.update({
      collection: 'products',
      id: product.id,
      data: { images: [...imageIds, media.id] },
      depth: 0,
      overrideAccess: false,
      req,
      user,
    })

    return {
      alt: media.alt,
      id: String(media.id),
      url: media.url,
    }
  })
}

export async function removeProductImage(request: Request) {
  return withProductImageTransaction(async (payload, req, user) => {
    const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!input) throw new BusinessRuleError('Choose an image to remove.')
    const productId = jsonText(input, 'productId', 'a product')
    const imageId = jsonText(input, 'imageId', 'an image')
    const product = await payload.findByID({
      collection: 'products',
      id: productId,
      depth: 0,
      overrideAccess: false,
      req,
      user,
    })
    const imageIds = (product.images ?? []).map(relationID).filter(Boolean)
    if (!imageIds.includes(imageId)) {
      throw new BusinessRuleError('That image is not attached to this product.')
    }

    await payload.update({
      collection: 'products',
      id: product.id,
      data: { images: imageIds.filter((id) => id !== imageId) },
      depth: 0,
      overrideAccess: false,
      req,
      user,
    })
    return { imageId, productId }
  })
}
