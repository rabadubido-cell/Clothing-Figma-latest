import { type PayloadRequest } from 'payload'
import { getCurrentUser } from '@/backend/auth/session'
import { getPayloadClient } from '@/lib/payload'
import { BusinessRuleError } from '@/domain/inventory/rules'
import { type Input } from './validation'
import { createProduct, createVariant, archiveProduct, deleteArchivedProduct } from './catalog'
import { stockIn, stockInFromQr, adjustInventory } from './stock'
import { recordSale, cancelRecordedSale, returnRecordedItem } from './sales'
import { decidePurchaseOrder } from './purchasing'
import { receiveItem } from './receiving'

export async function handleOperation(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401 })

  const input = (await request.json().catch(() => null)) as Input | null
  if (!input || typeof input.action !== 'string') {
    return Response.json({ error: 'Choose a valid operation.' }, { status: 400 })
  }

  const payload = await getPayloadClient()
  const transactionID = await payload.db.beginTransaction()
  const req = {
    ...(transactionID ? { transactionID } : {}),
    context: {},
    user,
  } as unknown as PayloadRequest

  try {
    let result: unknown
    switch (input.action) {
      case 'adjust-stock':
        result = await adjustInventory(input, user, payload, req)
        break
      case 'record-sale':
        result = await recordSale(input, user, payload, req)
        break
      case 'cancel-sale':
        result = await cancelRecordedSale(input, user, payload, req)
        break
      case 'return-sale-item':
        result = await returnRecordedItem(input, user, payload, req)
        break
      case 'purchase-order-decision':
        result = await decidePurchaseOrder(input, user, payload, req)
        break
      case 'receive-purchase-order-item':
        result = await receiveItem(input, user, payload, req)
        break
      case 'stock-in':
        result = await stockIn(input, user, payload, req)
        break
      case 'create-product':
        result = await createProduct(input, user, payload, req)
        break
      case 'create-variant':
        result = await createVariant(input, user, payload, req)
        break
      case 'qr-stock-in':
        result = await stockInFromQr(input, user, payload, req)
        break
      case 'archive-product':
        result = await archiveProduct(input, user, payload, req)
        break
      case 'delete-archived-product':
        result = await deleteArchivedProduct(input, user, payload, req)
        break
      default:
        throw new BusinessRuleError('Unknown operation.')
    }
    if (transactionID) await payload.db.commitTransaction(transactionID)
    return Response.json({ ok: true, result })
  } catch (error) {
    if (transactionID) await payload.db.rollbackTransaction(transactionID)
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    return Response.json(
      { error: 'Unable to complete the operation. No changes were saved.' },
      { status: 500 },
    )
  }
}
