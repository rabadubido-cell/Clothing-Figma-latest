import { type PayloadRequest } from 'payload'
import { type getCurrentUser } from '@/backend/auth/session'
import { type getPayloadClient } from '@/lib/payload'
import { BusinessRuleError, requireRole } from '@/domain/inventory/rules'
import { type Input, text, nonnegativeNumber, nonnegativeInteger } from './validation'

export async function createProduct(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['administrator', 'inventory', 'manager'])
  const name = text(input, 'name')
  const styleCode = text(input, 'styleCode').toUpperCase()
  const categoryId = text(input, 'categoryId')
  const season = text(input, 'season')
  if (!['Core', 'Spring / Summer', 'Fall / Winter', 'Holiday'].includes(season)) {
    throw new BusinessRuleError('Choose a valid season.')
  }
  const duplicate = await payload.find({
    collection: 'products',
    depth: 0,
    limit: 1,
    overrideAccess: false,
    req,
    user,
    where: { styleCode: { equals: styleCode } },
  })
  if (duplicate.docs.length) throw new BusinessRuleError('That style code is already in use.')
  await payload.findByID({
    collection: 'categories',
    id: categoryId,
    depth: 0,
    overrideAccess: false,
    req,
    user,
  })
  const supplierId =
    typeof input.supplierId === 'string' && input.supplierId.trim()
      ? input.supplierId.trim()
      : undefined
  if (supplierId) {
    await payload.findByID({
      collection: 'suppliers',
      id: supplierId,
      depth: 0,
      overrideAccess: false,
      req,
      user,
    })
  }
  const product = await payload.create({
    collection: 'products',
    data: {
      active: true,
      category: categoryId,
      description: typeof input.description === 'string' ? input.description.trim() : undefined,
      name,
      primarySupplier: supplierId,
      season: season as 'Core' | 'Spring / Summer' | 'Fall / Winter' | 'Holiday',
      styleCode,
    },
    overrideAccess: false,
    req,
    user,
  })
  return { id: String(product.id), name: product.name, styleCode }
}

export async function createVariant(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['administrator', 'inventory', 'manager'])
  const productId = text(input, 'productId')
  const sku = text(input, 'sku').toUpperCase()
  const size = text(input, 'size')
  const color = text(input, 'color')
  const openingStock = nonnegativeInteger(input, 'openingStock')
  const product = await payload.findByID({
    collection: 'products',
    id: productId,
    depth: 0,
    overrideAccess: false,
    req,
    user,
  })
  if (product.active === false) {
    throw new BusinessRuleError('Archived products cannot receive new variants.')
  }
  const duplicate = await payload.find({
    collection: 'variants',
    depth: 0,
    limit: 1,
    overrideAccess: false,
    req,
    user,
    where: {
      or: [
        { sku: { equals: sku } },
        {
          and: [
            { product: { equals: productId } },
            { size: { equals: size } },
            { color: { equals: color } },
          ],
        },
      ],
    },
  })
  if (duplicate.docs.length) {
    throw new BusinessRuleError('That SKU or size/color variant already exists.')
  }
  const variant = await payload.create({
    collection: 'variants',
    data: {
      color,
      cost: nonnegativeNumber(input, 'cost'),
      price: nonnegativeNumber(input, 'price'),
      product: productId,
      quantityOnHand: 0,
      reorderPoint: nonnegativeInteger(input, 'reorderPoint'),
      safetyStock: nonnegativeInteger(input, 'safetyStock'),
      size,
      sku,
    },
    overrideAccess: false,
    req,
    user,
  })
  if (openingStock > 0) {
    const context = { inventoryEvent: true }
    await payload.update({
      collection: 'variants',
      id: variant.id,
      context,
      data: { quantityOnHand: openingStock },
      overrideAccess: false,
      req,
      user,
    })
    await payload.create({
      collection: 'inventory-transactions',
      context,
      data: {
        balanceAfter: openingStock,
        quantity: openingStock,
        reason: 'Opening stock for new variant',
        recordedBy: user.id,
        reference: `OPENING-${sku}-${Date.now()}`,
        type: 'adjustment',
        variant: variant.id,
      },
      overrideAccess: false,
      req,
      user,
    })
  }
  return { id: String(variant.id), openingStock, productId, sku }
}

export async function archiveProduct(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['administrator', 'inventory', 'manager'])
  const product = await payload.update({
    collection: 'products',
    id: text(input, 'productId'),
    data: { active: false },
    overrideAccess: false,
    req,
    user,
  })
  return { id: product.id, name: product.name }
}

export async function deleteArchivedProduct(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['administrator', 'manager'])
  const productId = text(input, 'productId')
  const product = await payload.findByID({
    collection: 'products',
    id: productId,
    overrideAccess: false,
    req,
    user,
  })
  if (product.active !== false) {
    throw new BusinessRuleError('Archive this product before deleting it permanently.')
  }
  const variants = await payload.count({
    collection: 'variants',
    overrideAccess: false,
    req,
    user,
    where: { product: { equals: productId } },
  })
  if (variants.totalDocs > 0) {
    throw new BusinessRuleError(
      'This product still has variants. Keep it archived to preserve inventory history.',
    )
  }
  await payload.delete({
    collection: 'products',
    id: productId,
    overrideAccess: false,
    req,
    user,
  })
  return { id: productId, name: product.name }
}
