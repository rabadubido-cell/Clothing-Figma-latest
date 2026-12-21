import { type PayloadRequest } from 'payload'
import { type getCurrentUser } from '@/backend/auth/session'
import { type getPayloadClient } from '@/lib/payload'
import { receivePurchaseOrderItem, requireRole } from '@/domain/inventory/rules'
import { type Input, idOf, text, integer } from './validation'

export async function receiveItem(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['inventory', 'manager'])
  const item = await payload.findByID({
    collection: 'purchase-order-items',
    id: text(input, 'purchaseOrderItemId'),
    overrideAccess: true,
    req,
  })
  const quantity = integer(input, 'quantity')
  const next = receivePurchaseOrderItem(item.quantityOrdered, item.quantityReceived, quantity)
  const variant = await payload.findByID({
    collection: 'variants',
    id: idOf(item.variant),
    overrideAccess: true,
    req,
  })
  const stock = variant.quantityOnHand + quantity
  const poId = idOf(item.purchaseOrder)
  const receiptNumber = text(input, 'receiptNumber')
  await payload.update({
    collection: 'purchase-order-items',
    id: item.id,
    data: { quantityReceived: next.received },
    overrideAccess: true,
    req,
  })
  await payload.update({
    collection: 'variants',
    id: variant.id,
    data: { quantityOnHand: stock },
    overrideAccess: true,
    req,
  })
  await payload.create({
    collection: 'receipts',
    data: {
      receiptNumber,
      purchaseOrder: poId,
      purchaseOrderItem: item.id,
      quantityReceived: quantity,
      receivedAt: new Date().toISOString(),
      receivedBy: user.id,
      notes: typeof input.notes === 'string' ? input.notes.trim() : undefined,
    },
    overrideAccess: true,
    req,
  })
  await payload.create({
    collection: 'inventory-transactions',
    data: {
      variant: variant.id,
      type: 'receipt',
      quantity,
      balanceAfter: stock,
      reference: receiptNumber,
      recordedBy: user.id,
    },
    overrideAccess: true,
    req,
  })
  const siblings = await payload.find({
    collection: 'purchase-order-items',
    where: { purchaseOrder: { equals: poId } },
    limit: 100,
    overrideAccess: true,
    req,
  })
  const complete = siblings.docs.every((line) =>
    line.id === item.id
      ? next.received >= line.quantityOrdered
      : line.quantityReceived >= line.quantityOrdered,
  )
  await payload.update({
    collection: 'purchase-orders',
    id: poId,
    data: { status: complete ? 'received' : 'partially-received' },
    overrideAccess: true,
    req,
  })
  return { receiptNumber, stock, ...next }
}
