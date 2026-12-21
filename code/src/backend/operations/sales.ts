import { type PayloadRequest } from 'payload'
import { type getCurrentUser } from '@/backend/auth/session'
import { type getPayloadClient } from '@/lib/payload'
import { applySale, BusinessRuleError, cancelSale, requireRole, returnSaleItem } from '@/domain/inventory/rules'
import { type Input, idOf, text, integer } from './validation'

export async function recordSale(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['sales', 'manager'])
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new BusinessRuleError('Add at least one sale item.')
  }
  const items = input.items.map((raw) => {
    if (!raw || typeof raw !== 'object') throw new BusinessRuleError('Sale item is invalid.')
    const item = raw as Input
    const parsed = {
      variantId: text(item, 'variantId'),
      quantity: integer(item, 'quantity'),
      unitPrice: Number(item.unitPrice),
    }
    if (!Number.isFinite(parsed.unitPrice) || parsed.unitPrice < 0) {
      throw new BusinessRuleError('Unit price must be zero or greater.')
    }
    return parsed
  })
  const variants = await Promise.all(
    items.map((item) =>
      payload.findByID({ collection: 'variants', id: item.variantId, overrideAccess: true, req }),
    ),
  )
  const balances = variants.map((variant, index) =>
    applySale(variant.quantityOnHand, items[index].quantity),
  )
  const sale = await payload.create({
    collection: 'sales',
    data: {
      orderReference: text(input, 'orderReference'),
      channel: text(input, 'channel'),
      soldAt: typeof input.soldAt === 'string' ? input.soldAt : new Date().toISOString(),
      status: 'completed',
      recordedBy: user.id,
    },
    overrideAccess: true,
    req,
  })
  for (const [index, item] of items.entries()) {
    await payload.create({
      collection: 'sale-items',
      data: {
        sale: sale.id,
        variant: variants[index].id,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        returnedQuantity: 0,
      },
      overrideAccess: true,
      req,
    })
    await payload.update({
      collection: 'variants',
      id: variants[index].id,
      data: { quantityOnHand: balances[index] },
      overrideAccess: true,
      req,
    })
    await payload.create({
      collection: 'inventory-transactions',
      data: {
        variant: variants[index].id,
        type: 'sale',
        quantity: -item.quantity,
        balanceAfter: balances[index],
        reference: sale.orderReference,
        recordedBy: user.id,
      },
      overrideAccess: true,
      req,
    })
  }
  return { saleId: sale.id, orderReference: sale.orderReference }
}

export async function cancelRecordedSale(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['sales', 'manager'])
  const saleId = text(input, 'saleId')
  const sale = await payload.findByID({
    collection: 'sales',
    id: saleId,
    overrideAccess: true,
    req,
  })
  const lines = await payload.find({
    collection: 'sale-items',
    where: { sale: { equals: sale.id } },
    limit: 100,
    overrideAccess: true,
    req,
  })
  if (sale.status === 'cancelled') return { saleId, changed: false }
  for (const line of lines.docs) {
    const variant = await payload.findByID({
      collection: 'variants',
      id: idOf(line.variant),
      overrideAccess: true,
      req,
    })
    const quantityToRestore = line.quantity - line.returnedQuantity
    const next = cancelSale(variant.quantityOnHand, quantityToRestore, sale.status)
    await payload.update({
      collection: 'variants',
      id: variant.id,
      data: { quantityOnHand: next.stock },
      overrideAccess: true,
      req,
    })
    await payload.create({
      collection: 'inventory-transactions',
      data: {
        variant: variant.id,
        type: 'sale-cancellation',
        quantity: quantityToRestore,
        balanceAfter: next.stock,
        reference: sale.orderReference,
        recordedBy: user.id,
      },
      overrideAccess: true,
      req,
    })
  }
  await payload.update({
    collection: 'sales',
    id: sale.id,
    data: { status: 'cancelled', cancelledAt: new Date().toISOString() },
    overrideAccess: true,
    req,
  })
  return { saleId, changed: true }
}

export async function returnRecordedItem(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['inventory', 'manager'])
  const line = await payload.findByID({
    collection: 'sale-items',
    id: text(input, 'saleItemId'),
    overrideAccess: true,
    req,
  })
  const variant = await payload.findByID({
    collection: 'variants',
    id: idOf(line.variant),
    overrideAccess: true,
    req,
  })
  const quantity = integer(input, 'quantity')
  const next = returnSaleItem(
    variant.quantityOnHand,
    line.quantity,
    line.returnedQuantity,
    quantity,
  )
  await payload.update({
    collection: 'sale-items',
    id: line.id,
    data: { returnedQuantity: next.returnedQuantity },
    overrideAccess: true,
    req,
  })
  await payload.update({
    collection: 'variants',
    id: variant.id,
    data: { quantityOnHand: next.stock },
    overrideAccess: true,
    req,
  })
  await payload.create({
    collection: 'inventory-transactions',
    data: {
      variant: variant.id,
      type: 'return',
      quantity,
      balanceAfter: next.stock,
      reference: text(input, 'reference'),
      reason: typeof input.reason === 'string' ? input.reason.trim() : undefined,
      recordedBy: user.id,
    },
    overrideAccess: true,
    req,
  })
  return next
}
