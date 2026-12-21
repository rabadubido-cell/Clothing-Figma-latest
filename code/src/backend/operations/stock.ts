import { type PayloadRequest } from 'payload'
import { type getCurrentUser } from '@/backend/auth/session'
import { type getPayloadClient } from '@/lib/payload'
import { adjustStock, BusinessRuleError, requireRole } from '@/domain/inventory/rules'
import { parseInventoryQr } from '@/domain/inventory/qr-stock'
import { type Input, text, integer } from './validation'

export async function stockIn(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['administrator', 'inventory', 'manager', 'production'])
  return recordStockIn({
    payload,
    productReference: text(input, 'productId'),
    quantity: integer(input, 'quantity'),
    reference: text(input, 'reference'),
    req,
    size: text(input, 'size'),
    user,
    variantReference: text(input, 'variantId'),
  })
}

export async function stockInFromQr(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['administrator', 'inventory', 'manager', 'production'])
  const parsed = parseInventoryQr(text(input, 'qrPayload'))
  return recordStockIn({
    payload,
    productReference: parsed.product,
    quantity: parsed.quantity,
    reference:
      typeof input.reference === 'string' && input.reference.trim()
        ? input.reference.trim()
        : `QR-${Date.now()}`,
    req,
    size: parsed.size,
    user,
    variantReference: parsed.variant,
  })
}

async function recordStockIn({
  payload,
  productReference,
  quantity,
  reference,
  req,
  size,
  user,
  variantReference,
}: {
  payload: Awaited<ReturnType<typeof getPayloadClient>>
  productReference: string
  quantity: number
  reference: string
  req: PayloadRequest
  size: string
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>
  variantReference: string
}) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new BusinessRuleError('Stock-in quantity must be a positive whole number.')
  }
  const variants = await payload.find({
    collection: 'variants',
    depth: 1,
    limit: 1,
    overrideAccess: false,
    req,
    user,
    where: {
      or: [
        { id: { equals: variantReference } },
        { sku: { equals: variantReference } },
        { barcode: { equals: variantReference } },
      ],
    },
  })
  const variant = variants.docs[0]
  if (!variant) throw new BusinessRuleError('QR variant was not found.')
  const product =
    variant.product && typeof variant.product === 'object'
      ? variant.product
      : await payload.findByID({
          collection: 'products',
          id: variant.product,
          overrideAccess: false,
          req,
          user,
        })
  const productKeys = [String(product.id), product.name, product.styleCode ?? ''].map((value) =>
    value.toLowerCase(),
  )
  if (!productKeys.includes(productReference.toLowerCase())) {
    throw new BusinessRuleError('QR product does not match the selected variant.')
  }
  if (variant.size.toLowerCase() !== size.toLowerCase()) {
    throw new BusinessRuleError('QR size does not match the selected variant.')
  }
  if (product.active === false) {
    throw new BusinessRuleError('Archived products cannot receive stock.')
  }

  const balance = variant.quantityOnHand + quantity
  const context = { inventoryEvent: true }
  await payload.update({
    collection: 'variants',
    id: variant.id,
    context,
    data: { quantityOnHand: balance },
    overrideAccess: false,
    req,
    user,
  })
  await payload.create({
    collection: 'inventory-transactions',
    context,
    data: {
      balanceAfter: balance,
      quantity,
      recordedBy: user.id,
      reason: 'Stock received into inventory',
      reference,
      type: 'receipt',
      variant: variant.id,
    },
    overrideAccess: false,
    req,
    user,
  })
  return {
    balance,
    product: product.name,
    quantity,
    size: variant.size,
    sku: variant.sku,
  }
}

export async function adjustInventory(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['inventory', 'manager'])
  const variantId = text(input, 'variantId')
  const change = integer(input, 'change')
  const reason = text(input, 'reason')
  const variant = await payload.findByID({
    collection: 'variants',
    id: variantId,
    overrideAccess: true,
    req,
  })
  const balance = adjustStock(variant.quantityOnHand, change, reason)
  await payload.update({
    collection: 'variants',
    id: variant.id,
    data: { quantityOnHand: balance },
    overrideAccess: true,
    req,
  })
  await payload.create({
    collection: 'inventory-transactions',
    data: {
      variant: variant.id,
      type: 'adjustment',
      quantity: change,
      balanceAfter: balance,
      reference: text(input, 'reference'),
      reason,
      recordedBy: user.id,
    },
    overrideAccess: true,
    req,
  })
  return { variantId, balance }
}
