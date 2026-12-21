import { type PayloadRequest } from 'payload'
import { type getCurrentUser } from '@/backend/auth/session'
import { type getPayloadClient } from '@/lib/payload'
import { requireRole, transitionPurchaseOrder } from '@/domain/inventory/rules'
import { type Input, text } from './validation'

export async function decidePurchaseOrder(
  input: Input,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  req: PayloadRequest,
) {
  requireRole(user.role, ['manager'])
  const purchaseOrderId = text(input, 'purchaseOrderId')
  const action = text(input, 'decision')
  const po = await payload.findByID({
    collection: 'purchase-orders',
    id: purchaseOrderId,
    overrideAccess: true,
    req,
  })
  const status = transitionPurchaseOrder(po.status, action, user.role)
  const now = new Date().toISOString()
  const audit =
    action === 'approve'
      ? { approvedBy: user.id, approvedAt: now }
      : action === 'reject'
        ? {
            rejectedBy: user.id,
            rejectedAt: now,
            rejectionReason: text(input, 'reason'),
          }
        : {}
  await payload.update({
    collection: 'purchase-orders',
    id: po.id,
    data: { status, ...audit },
    overrideAccess: true,
    req,
  })
  return { purchaseOrderId, status }
}
