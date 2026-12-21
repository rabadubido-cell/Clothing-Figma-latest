import type { TransactionSql } from 'postgres'
import { sql } from '@/lib/db'
import { getCurrentUser } from '@/backend/auth/session'
import type { StaffRole } from '@/backend/access/staff'
import {
  applySale,
  BusinessRuleError,
  cancelSale,
  receivePurchaseOrderItem,
  requireRole,
  returnSaleItem,
  adjustStock,
} from '@/domain/inventory/rules'
import { parseInventoryQr } from '@/domain/inventory/qr-stock'
import {
  assertStockAvailable,
  calculateOrderTotals,
  assertResalableQuantity,
  assertReturnQuantity,
  isWithinReturnWindow,
  transitionCustomerOrder,
  type CustomerOrderAction,
  type CustomerOrderStatus,
} from '@/domain/commerce/rules'
import {
  isSizeSystem,
  normalizeSizeLabel,
  sizeSystemsForCategory,
  type SizeSystem,
} from '@/domain/catalog/sizing'
import { createSupabaseAdminClient } from '@/lib/supabase'
import {
  getIntegrationReadiness,
  integrationProviders,
  type IntegrationProvider,
} from '@/backend/integrations/config'
import { processEmailOutboxBatch } from '@/backend/integrations/email-outbox'
import { isCityInProvince } from '@/philippine-address-data'

type Input = Record<string, unknown>

type Tx = TransactionSql

const text = (input: Input, field: string) => {
  const value = input[field]
  if (typeof value !== 'string' || !value.trim()) {
    throw new BusinessRuleError(`Enter ${field.replaceAll(/([A-Z])/g, ' $1').toLowerCase()}.`)
  }
  return value.trim()
}

const optionalText = (input: Input, field: string) => {
  const value = input[field]
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

const productAudience = (input: Input) => {
  if (!Object.hasOwn(input, 'audience')) return { provided: false, value: null }
  const value = input.audience
  if (value === null || (typeof value === 'string' && !value.trim())) {
    return { provided: true, value: null }
  }
  if (value === 'women' || value === 'men' || value === 'unisex') {
    return { provided: true, value }
  }
  throw new BusinessRuleError('Choose Women, Men, or Unisex, or leave the audience unassigned.')
}

const integer = (input: Input, field: string) => {
  const value = input[field]
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new BusinessRuleError(`${field} must be a whole number.`)
  }
  return value
}

const nonnegativeNumber = (input: Input, field: string) => {
  const value = input[field]
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new BusinessRuleError(`${field} must be zero or greater.`)
  }
  return value
}

const nonnegativeInteger = (input: Input, field: string) => {
  const value = integer(input, field)
  if (value < 0) throw new BusinessRuleError(`${field} cannot be negative.`)
  return value
}

const remark = (reason: string, reference: string) => `${reason} :: ${reference}`

export async function handleOperation(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401 })

  const input = (await request.json().catch(() => null)) as Input | null
  if (!input || typeof input.action !== 'string') {
    return Response.json({ error: 'Choose a valid operation.' }, { status: 400 })
  }

  try {
    const result = await sql.begin(async (tx) => {
      switch (input.action) {
        case 'adjust-stock':
          return adjustInventory(input, user, tx)
        case 'record-sale':
          return recordSale(input, user, tx)
        case 'cancel-sale':
          return cancelRecordedSale(input, user, tx)
        case 'return-sale-item':
          return returnRecordedItem(input, user, tx)
        case 'return-sale-items':
          return returnRecordedItems(input, user, tx)
        case 'customer-order-transition':
          return transitionCustomerOrderStatus(input, user, tx)
        case 'customer-tiktok-order-create':
          return createTikTokOrder(input, user, tx)
        case 'mark-notification-read':
          return markNotificationRead(input, user, tx)
        case 'mark-all-notifications-read':
          return markAllNotificationsRead(user, tx)
        case 'customer-return-create':
          return createCustomerReturn(input, user, tx)
        case 'customer-return-decision':
          return decideCustomerReturn(input, user, tx)
        case 'customer-return-inspection':
          return inspectCustomerReturn(input, user, tx)
        case 'customer-return-refund':
          return refundCustomerReturn(input, user, tx)
        case 'customer-return-advance':
          return advanceCustomerReturn(input, user, tx)
        case 'customer-return-receive':
          return receiveCustomerReturn(input, user, tx)
        case 'purchase-order-decision':
          return decidePurchaseOrder(input, user, tx)
        case 'receive-purchase-order-item':
          return receiveItem(input, user, tx)
        case 'create-purchase-order':
          return createPurchaseOrder(input, user, tx)
        case 'stock-in':
          return stockIn(input, user, tx)
        case 'qr-stock-in':
          return stockInFromQr(input, user, tx)
        case 'qr-stock-out':
          return stockOutFromQr(input, user, tx)
        case 'create-product':
          return createProduct(input, user, tx)
        case 'create-supplier-product':
          return createSupplierProduct(input, user, tx)
        case 'update-product':
          return updateProduct(input, user, tx)
        case 'get-product':
          return getProduct(input, user, tx)
        case 'create-category':
          return createCategory(input, user, tx)
        case 'create-size':
          return createSize(input, user, tx)
        case 'update-size-chart':
          return updateSizeChart(input, user, tx)
        case 'create-variant':
          return createVariant(input, user, tx)
        case 'create-product-variants':
          return createProductVariants(input, user, tx)
        case 'sync-product-variants':
          return syncProductVariants(input, user, tx)
        case 'update-variant':
          return updateVariant(input, user, tx)
        case 'create-supplier':
          return createSupplier(input, user, tx)
        case 'update-supplier':
          return updateSupplier(input, user, tx)
        case 'set-supplier-status':
          return setSupplierStatus(input, user, tx)
        case 'upsert-supplier-product':
          return upsertSupplierProduct(input, user, tx)
        case 'delete-supplier-product':
          return deleteSupplierProduct(input, user, tx)
        case 'delete-supplier':
          return deleteSupplier(input, user, tx)
        case 'set-variant-active':
          return setVariantActive(input, user, tx)
        case 'delete-product':
          return deleteProduct(input, user, tx)
        case 'create-user':
          return createUserAccount(input, user, tx)
        case 'update-user':
          return updateUserAccount(input, user, tx)
        case 'delete-user':
          return deleteUserAccount(input, user, tx)
        case 'create-warehouse':
          return createWarehouse(input, user, tx)
        case 'set-warehouse-default':
          return setWarehouseDefault(input, user, tx)
        case 'set-warehouse-active':
          return setWarehouseActive(input, user, tx)
        case 'update-warehouse':
          return updateWarehouse(input, user, tx)
        case 'delete-warehouse':
          return deleteWarehouse(input, user, tx)
        case 'create-courier':
          return createCourier(input, user, tx)
        case 'update-courier':
          return updateCourier(input, user, tx)
        case 'set-courier-default':
          return setCourierDefault(input, user, tx)
        case 'set-courier-active':
          return setCourierActive(input, user, tx)
        case 'delete-courier':
          return deleteCourier(input, user, tx)
        case 'create-plan':
          return createPlan(input, user, tx)
        case 'delete-plan':
          return deletePlan(input, user, tx)
        case 'create-transfer':
          return createTransfer(input, user, tx)
        case 'ship-transfer':
          return shipTransfer(input, user, tx)
        case 'receive-transfer':
          return receiveTransfer(input, user, tx)
        case 'advance-transfer':
          return advanceTransfer(input, user, tx)
        case 'cancel-transfer':
          return cancelTransfer(input, user, tx)
        case 'create-material':
          return createMaterial(input, user, tx)
        case 'receive-material':
          return receiveMaterial(input, user, tx)
        case 'adjust-material':
          return adjustMaterial(input, user, tx)
        case 'create-work-order':
          return createWorkOrder(input, user, tx)
        case 'transition-work-order':
          return transitionWorkOrder(input, user, tx)
        case 'set-integration-connection':
          return setIntegrationConnection(input, user, tx)
        case 'create-integration-connection':
          return createIntegrationConnection(input, user, tx)
        case 'update-integration-connection':
          return updateIntegrationConnection(input, user, tx)
        case 'test-integration-connection':
          return testIntegrationConnection(input, user, tx)
        case 'retry-webhook-event':
          return retryWebhookEvent(input, user, tx)
        case 'simulate-webhook-event':
          return simulateWebhookEvent(user, tx)
        case 'upsert-channel-mapping':
          return upsertChannelMapping(input, user, tx)
        case 'delete-channel-mapping':
          return deleteChannelMapping(input, user, tx)
        case 'process-email-outbox':
          return processEmailOutbox(input, user, tx)
        case 'calculate-landing-cost':
          const baseCost = Number(optionalText(input, 'baseCost')) || 0
          const shipping = Number(optionalText(input, 'shipping')) || 0
          const tariffs = Number(optionalText(input, 'tariffs')) || 0
          const handling = Number(optionalText(input, 'handling')) || 0
          const quantity = Number(optionalText(input, 'quantity')) || 1
          const totalLandingCost = baseCost + shipping + tariffs + handling
          const costPerUnit = totalLandingCost / quantity
          return {
            totalLandingCost,
            costPerUnit,
          }
        default:
          throw new BusinessRuleError('Unknown operation.')
      }
    })
    return Response.json({ ok: true, result })
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    console.error('Operation failed:', error)
    if (['CONNECTION_CLOSED', 'ECONNRESET'].includes(databaseErrorCode(error) ?? '')) {
      return Response.json(
        {
          error:
            'Database connection interrupted. The operation may have completed; verify the record before retrying.',
        },
        { status: 503 },
      )
    }
    if (
      [
        'create-size',
        'update-size-chart',
        'create-variant',
        'create-product-variants',
        'create-supplier-product',
        'update-variant',
      ].includes(input.action) &&
      ['42P01', '42703'].includes(databaseErrorCode(error) ?? '')
    ) {
      return Response.json(
        {
          error:
            'Product size data is not installed. Apply the latest Supabase migration, then retry.',
        },
        { status: 503 },
      )
    }
    return Response.json(
      { error: 'Unable to complete the operation. No changes were saved.' },
      { status: 500 },
    )
  }
}

function databaseErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return
  return typeof error.code === 'string' ? error.code : undefined
}

type VariantRow = {
  variant_id: number
  product_id: number
  product_name: string
  sku: string
  size: string
  color: string
  stock: number
  reorder_point: number
  safety_stock: number
}

// The migration seeds MAIN as warehouse 1; requests without a warehouse use it.
const DEFAULT_WAREHOUSE_ID = 1

function warehouseIdFor(input: Input) {
  const value = input.warehouseId
  if (value === undefined || value === null || value === '') return DEFAULT_WAREHOUSE_ID
  return positiveId(value, 'warehouse')
}

async function loadVariant(
  tx: Tx,
  key: string,
  warehouseId = DEFAULT_WAREHOUSE_ID,
): Promise<VariantRow> {
  const trimmed = key.trim()
  const numeric = Number(trimmed)
  const byId = Number.isInteger(numeric) && String(numeric) === trimmed
  const condition = byId ? sql`v.variant_id = ${numeric}` : sql`v.sku = ${trimmed}`
  const rows = await tx<VariantRow[]>`
    select
      v.variant_id,
      v.product_id,
      p.product_name,
      v.sku,
      v.size,
      v.color,
      coalesce(i.quantity_on_hand, 0) as stock,
      coalesce(i.reorder_point, 10) as reorder_point,
      coalesce(i.safety_stock, 5) as safety_stock
    from public.product_variants v
    join public.products p on p.product_id = v.product_id
    left join public.inventory i
      on i.variant_id = v.variant_id and i.warehouse_id = ${warehouseId}
    where ${condition}
    limit 1
    for update of v
  `
  const variant = rows[0]
  if (!variant) throw new BusinessRuleError('That variant was not found.')
  return variant
}

/** Locks (or creates) the inventory row for a variant in one warehouse. */
async function lockStock(
  tx: Tx,
  variantId: number,
  warehouseId = DEFAULT_WAREHOUSE_ID,
): Promise<number> {
  await tx`
    insert into public.inventory (variant_id, warehouse_id, quantity_on_hand)
    values (${variantId}, ${warehouseId}, 0)
    on conflict (variant_id, warehouse_id) do nothing
  `
  const rows = await tx<{ quantity_on_hand: number }[]>`
    select quantity_on_hand from public.inventory
    where variant_id = ${variantId} and warehouse_id = ${warehouseId}
    for update
  `
  return Number(rows[0].quantity_on_hand)
}

type StockMovementType =
  | 'SALE'
  | 'CANCELLATION'
  | 'RETURN'
  | 'RECEIPT'
  | 'ADJUSTMENT'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'PRODUCTION'

async function saveStock(
  tx: Tx,
  variantId: number,
  warehouseId: number,
  type: StockMovementType,
  quantity: number,
  remarks: string,
  userId: string,
) {
  await tx`
    insert into public.inventory_transactions
      (variant_id, warehouse_id, user_id, transaction_type, quantity, remarks)
    values (${variantId}, ${warehouseId}, ${userId}::uuid, ${type}, ${quantity}, ${remarks})
  `
}

async function adjustInventory(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['inventory', 'manager'])
  const variantId = text(input, 'variantId')
  const warehouseId = warehouseIdFor(input)
  const change = integer(input, 'change')
  const reason = text(input, 'reason')
  const reference = text(input, 'reference')

  const variant = await loadVariant(tx, variantId, warehouseId)
  const current = await lockStock(tx, variant.variant_id, warehouseId)
  const balance = adjustStock(current, change, reason)
  await saveStock(
    tx,
    variant.variant_id,
    warehouseId,
    'ADJUSTMENT',
    change,
    remark(reason, reference),
    user!.id,
  )
  return { variantId, warehouseId: String(warehouseId), balance }
}

async function recordSale(input: Input, user: Awaited<ReturnType<typeof getCurrentUser>>, tx: Tx) {
  requireRole(user!.role as StaffRole, ['sales', 'manager'])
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

  const orderReference = text(input, 'orderReference')
  const channel = text(input, 'channel')
  const warehouseId = warehouseIdFor(input)
  const soldAt =
    typeof input.soldAt === 'string' && input.soldAt ? input.soldAt : new Date().toISOString()

  const existing = await tx`
    select 1 from public.sales where order_reference = ${orderReference}
  `
  if (existing.length) throw new BusinessRuleError('That order reference is already recorded.')

  const variantByKey = new Map<string, VariantRow>()
  for (const key of [...new Set(items.map((item) => item.variantId))].sort()) {
    variantByKey.set(key, await loadVariant(tx, key, warehouseId))
  }
  const requestedByVariant = new Map<string, number>()
  for (const item of items) {
    requestedByVariant.set(
      item.variantId,
      (requestedByVariant.get(item.variantId) ?? 0) + item.quantity,
    )
  }
  for (const [key, quantity] of requestedByVariant) {
    applySale(variantByKey.get(key)!.stock, quantity)
  }
  const total = items.reduce((sum, item, index) => sum + item.quantity * item.unitPrice, 0)

  const saleRows = await tx<{ sale_id: number }[]>`
    insert into public.sales
      (order_reference, channel, user_id, sale_date, total_amount, status, warehouse_id)
    values
      (${orderReference}, ${channel}, ${user!.id}::uuid, ${soldAt}, ${total}, 'Completed',
       ${warehouseId})
    returning sale_id
  `
  const saleId = saleRows[0].sale_id
  for (const item of items) {
    await tx`
      insert into public.sale_items (sale_id, variant_id, quantity, unit_price)
      values (
        ${saleId}, ${variantByKey.get(item.variantId)!.variant_id}, ${item.quantity},
        ${item.unitPrice}
      )
    `
  }
  for (const item of items) {
    const variant = variantByKey.get(item.variantId)!
    await saveStock(
      tx,
      variant.variant_id,
      warehouseId,
      'SALE',
      -item.quantity,
      remark(`Sold via ${channel}`, orderReference),
      user!.id,
    )
  }
  return { saleId: String(saleId), orderReference, warehouseId: String(warehouseId), total }
}

async function cancelRecordedSale(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['sales', 'manager'])
  const saleId = Number(text(input, 'saleId'))
  if (!Number.isInteger(saleId)) throw new BusinessRuleError('Choose a valid sale.')

  const sales = await tx<
    {
      sale_id: number
      order_reference: string
      status: string
      warehouse_id: number
    }[]
  >`
    select sale_id, order_reference, status, warehouse_id
    from public.sales
    where sale_id = ${saleId}
    for update
  `
  const sale = sales[0]
  if (!sale) throw new BusinessRuleError('That sale was not found.')
  if (sale.status === 'Cancelled') return { saleId, changed: false }
  if (sale.status !== 'Completed') {
    throw new BusinessRuleError('Only a completed sale can be cancelled.')
  }

  const lines = await tx<{ sale_item_id: number; variant_id: number; quantity: number }[]>`
    select sale_item_id, variant_id, quantity
    from public.sale_items
    where sale_id = ${saleId}
  `
  for (const line of lines) {
    const returned = await returnedQuantityForLine(tx, line.sale_item_id)
    const restore = line.quantity - returned
    if (restore <= 0) continue
    const variant = await loadVariant(tx, String(line.variant_id), sale.warehouse_id)
    const current = await lockStock(tx, variant.variant_id, sale.warehouse_id)
    cancelSale(current, restore, 'completed')
    await saveStock(
      tx,
      variant.variant_id,
      sale.warehouse_id,
      'CANCELLATION',
      restore,
      remark('Sale cancelled', sale.order_reference),
      user!.id,
    )
  }
  await tx`
    update public.sales set status = 'Cancelled' where sale_id = ${saleId}
  `
  return { saleId: String(saleId), changed: true }
}

async function returnedQuantityForLine(tx: Tx, saleItemId: number) {
  const rows = await tx<{ returned: string | number }[]>`
    select coalesce(sum(t.quantity), 0) as returned
    from public.inventory_transactions t
    where t.transaction_type = 'RETURN'
      and t.remarks like ${'% :: SALE_ITEM:' + saleItemId}
  `
  return Number(rows[0]?.returned ?? 0)
}

async function returnRecordedItem(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['inventory', 'manager'])
  const saleItemId = Number(text(input, 'saleItemId'))
  if (!Number.isInteger(saleItemId)) throw new BusinessRuleError('Choose a valid sale line.')

  const lines = await tx<{ sale_id: number; variant_id: number; quantity: number }[]>`
    select sale_id, variant_id, quantity
    from public.sale_items
    where sale_item_id = ${saleItemId}
    for update
  `
  const line = lines[0]
  if (!line) throw new BusinessRuleError('That sale line was not found.')

  const sales = await tx<{ order_reference: string; status: string; warehouse_id: number }[]>`
    select order_reference, status, warehouse_id
    from public.sales
    where sale_id = ${line.sale_id}
    for update
  `
  const sale = sales[0]
  if (!sale) throw new BusinessRuleError('That sale was not found.')
  if (sale.status === 'Cancelled') {
    throw new BusinessRuleError('A cancelled sale cannot receive returns.')
  }

  const quantity = integer(input, 'quantity')
  const reason = optionalText(input, 'reason') ?? 'Product return'
  const returned = await returnedQuantityForLine(tx, saleItemId)
  const variant = await loadVariant(tx, String(line.variant_id), sale.warehouse_id)
  const current = await lockStock(tx, variant.variant_id, sale.warehouse_id)
  const next = returnSaleItem(current, line.quantity, returned, quantity)
  await saveStock(
    tx,
    variant.variant_id,
    sale.warehouse_id,
    'RETURN',
    quantity,
    remark(reason, `SALE_ITEM:${saleItemId}`),
    user!.id,
  )
  return {
    saleItemId: String(saleItemId),
    stock: next.stock,
    returnedQuantity: next.returnedQuantity,
  }
}

async function returnRecordedItems(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 100) {
    throw new BusinessRuleError('Choose between 1 and 100 sale lines to return.')
  }

  const seen = new Set<number>()
  const results = []
  for (const value of input.items) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new BusinessRuleError('A return line is invalid.')
    }
    const item = value as Input
    const saleItemId = Number(text(item, 'saleItemId'))
    const quantity = integer(item, 'quantity')
    if (!Number.isSafeInteger(saleItemId) || saleItemId <= 0) {
      throw new BusinessRuleError('Choose a valid sale line.')
    }
    if (seen.has(saleItemId)) {
      throw new BusinessRuleError('Each sale line can appear only once in a return.')
    }
    seen.add(saleItemId)
    results.push(
      await returnRecordedItem(
        { saleItemId: String(saleItemId), quantity, reason: optionalText(item, 'reason') },
        user,
        tx,
      ),
    )
  }
  return { items: results }
}

async function transitionCustomerOrderStatus(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  const orderId = Number(text(input, 'orderId'))
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new BusinessRuleError('Choose a valid customer order.')
  }
  const actions = ['accept', 'reject', 'prepare', 'handoff', 'deliver', 'cancel'] as const
  const actionText = text(input, 'orderAction')
  if (!actions.includes(actionText as (typeof actions)[number])) {
    throw new BusinessRuleError('Choose a valid order action.')
  }
  const action = actionText as CustomerOrderAction
  const rows = await tx<
    {
      order_id: number
      order_number: string
      customer_name: string
      customer_email: string
      status: string
      payment_status: string
      total_amount: string | number
      warehouse_id: number
    }[]
  >`
    select order_id, order_number, customer_name, customer_email, status, payment_status,
      total_amount, warehouse_id
    from public.customer_orders
    where order_id = ${orderId}
    for update
  `
  const order = rows[0]
  if (!order) throw new BusinessRuleError('That customer order was not found.')
  const nextStatus = transitionCustomerOrder(
    order.status as CustomerOrderStatus,
    action,
    user!.role as StaffRole,
  )

  const reason =
    action === 'reject' || action === 'cancel' ? text(input, 'reason') : optionalText(input, 'note')
  if (reason && reason.length > 300) {
    throw new BusinessRuleError('Order notes must be 300 characters or fewer.')
  }
  let courierName: string | null = null
  let trackingNumber: string | null = null
  if (action === 'handoff') {
    const courierId = optionalText(input, 'courierId')
    let prefix = 'TRK'
    if (courierId) {
      const couriers = await tx<{ courier_name: string; tracking_prefix: string }[]>`
        select courier_name, tracking_prefix
        from public.couriers
        where courier_id = ${positiveId(courierId, 'courier')}
      `
      if (!couriers[0]) throw new BusinessRuleError('Choose a valid courier.')
      courierName = couriers[0].courier_name
      prefix = couriers[0].tracking_prefix
    } else {
      courierName = text(input, 'courierName')
    }
    trackingNumber =
      optionalText(input, 'trackingNumber') ?? (await generateTrackingNumber(tx, prefix))
  }

  if (action === 'handoff') {
    const lines = await tx<{ variant_id: number; quantity: number }[]>`
      select variant_id, quantity
      from public.customer_order_items
      where order_id = ${orderId}
      order by variant_id
      for update
    `
    if (!lines.length) throw new BusinessRuleError('This order has no items to hand off.')
    for (const line of lines) {
      const current = await lockStock(tx, line.variant_id, order.warehouse_id)
      applySale(current, line.quantity)
      await saveStock(
        tx,
        line.variant_id,
        order.warehouse_id,
        'SALE',
        -line.quantity,
        remark(`Customer order handed to courier`, order.order_number),
        user!.id,
      )
    }
    const shipments = await tx<{ shipment_id: number }[]>`
      insert into public.shipments
        (order_id, external_shipment_id, waybill_number, courier_name, tracking_number, status)
      values (
        ${orderId}, ${`ORDER-${order.order_number}`}, ${trackingNumber}, ${courierName},
        ${trackingNumber}, 'in_transit'
      )
      returning shipment_id
    `
    await tx`
      insert into public.shipment_events (shipment_id, status, description)
      values (${shipments[0].shipment_id}, 'in_transit', ${`Handed to ${courierName}`})
    `
  }

  const refundDue = (action === 'reject' || action === 'cancel') && order.payment_status === 'paid'
  await tx`
    update public.customer_orders
    set status = ${nextStatus},
      status_updated_at = now(),
      accepted_by = case when ${action === 'accept'} then ${user!.id}::uuid else accepted_by end,
      delivered_at = case when ${action === 'deliver'} then now() else delivered_at end,
      courier_name = case when ${action === 'handoff'} then ${courierName} else courier_name end,
      tracking_number = case when ${action === 'handoff'} then ${trackingNumber} else tracking_number end,
      cancellation_reason = case when ${reason !== undefined} then ${reason ?? null} else cancellation_reason end,
      payment_status = case when ${refundDue} then 'refund_due' else payment_status end,
      refund_amount = case when ${refundDue} then total_amount else refund_amount end,
      updated_at = now()
    where order_id = ${orderId}
  `
  if (action === 'deliver') {
    const delivered = await tx<{ shipment_id: number }[]>`
      update public.shipments
      set status = 'delivered', updated_at = now()
      where order_id = ${orderId} and status <> 'delivered'
      returning shipment_id
    `
    if (delivered[0]) {
      await tx`
        insert into public.shipment_events (shipment_id, status, description)
        values (${delivered[0].shipment_id}, 'delivered', 'Order marked delivered')
      `
    }
  }
  await tx`
    insert into public.customer_order_events
      (order_id, from_status, to_status, actor_type, actor_staff_id, note)
    values (${orderId}, ${order.status}, ${nextStatus}, 'staff', ${user!.id}::uuid, ${reason ?? null})
  `
  const targetRoles =
    nextStatus === 'accepted' || nextStatus === 'preparing'
      ? ['inventory', 'manager', 'administrator']
      : nextStatus === 'in_transit' || nextStatus === 'delivered'
        ? ['sales', 'inventory', 'manager', 'administrator']
        : ['sales', 'manager', 'administrator']
  await tx`
    insert into public.operations_notifications
      (target_roles, title, message, entity_type, entity_id, created_by)
    values (
      ${targetRoles}, 'Customer order updated',
      ${`${order.order_number} · ${nextStatus.replaceAll('_', ' ')}`},
      'customer_order', ${orderId}, ${user!.id}::uuid
    )
  `
  if (['accepted', 'in_transit', 'delivered', 'cancelled', 'rejected'].includes(nextStatus)) {
    const subject =
      nextStatus === 'accepted'
        ? `Order ${order.order_number} accepted`
        : nextStatus === 'in_transit'
          ? `Order ${order.order_number} is on the way`
          : nextStatus === 'delivered'
            ? `Order ${order.order_number} delivered`
            : `Order ${order.order_number} ${nextStatus}`
    await tx`
      insert into public.email_outbox
        (to_email, subject, body_text, template, related_entity_type, related_entity_id, dedupe_key)
      values (
        ${order.customer_email}, ${subject},
        ${`Hi ${order.customer_name}, your Threadline order ${order.order_number} is now ${nextStatus.replaceAll('_', ' ')}.`},
        ${`order_${nextStatus}`}, 'customer_order', ${String(orderId)},
        ${`order:${orderId}:${nextStatus}`}
      )
      on conflict (dedupe_key) do nothing
    `
  }
  return {
    orderId: String(orderId),
    number: order.order_number,
    status: nextStatus,
    refundDue: Boolean(refundDue),
  }
}

async function markNotificationRead(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  const notificationId = Number(text(input, 'notificationId'))
  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    throw new BusinessRuleError('Choose a valid notification.')
  }
  const rows = await tx<{ notification_id: number }[]>`
    select notification_id
    from public.operations_notifications
    where notification_id = ${notificationId}
      and target_roles @> ARRAY[${user!.role}]::text[]
  `
  if (!rows.length) throw new BusinessRuleError('That notification is no longer available.')
  await tx`
    insert into public.operations_notification_reads (notification_id, user_id)
    values (${notificationId}, ${user!.id}::uuid)
    on conflict (notification_id, user_id) do nothing
  `
  return { notificationId: String(notificationId), read: true }
}

async function markAllNotificationsRead(
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  const inserted = await tx<{ notification_id: number }[]>`
    insert into public.operations_notification_reads (notification_id, user_id)
    select n.notification_id, ${user!.id}::uuid
    from public.operations_notifications n
    where n.target_roles @> ARRAY[${user!.role}]::text[]
    on conflict (notification_id, user_id) do nothing
    returning notification_id
  `
  return { marked: inserted.length }
}

function positiveId(value: unknown, label: string) {
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0) throw new BusinessRuleError(`Choose a valid ${label}.`)
  return id
}

async function generateTrackingNumber(tx: Tx, prefix: string) {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '')
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = `${prefix}-${date}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    const exists = await tx`
      select 1 from public.shipments where tracking_number = ${candidate} limit 1
    `
    if (!exists.length) return candidate
  }
  throw new BusinessRuleError('Unable to generate a unique tracking number. Try again.')
}

async function createTikTokOrder(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['sales', 'manager'])
  const providedReference = optionalText(input, 'externalReference')
  let externalReference = providedReference
  if (!externalReference) {
    const date = new Date().toISOString().slice(0, 10).replaceAll('-', '')
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = `TTS-${date}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
      const dup = await tx`
        select 1 from public.customer_orders where external_reference = ${candidate} limit 1
      `
      if (!dup.length) {
        externalReference = candidate
        break
      }
    }
    if (!externalReference) {
      throw new BusinessRuleError('Unable to generate a TikTok order reference. Try again.')
    }
  }
  if (externalReference.length > 120)
    throw new BusinessRuleError('TikTok order reference must be 120 characters or fewer.')
  const customerName = text(input, 'customerName')
  const customerEmail = text(input, 'customerEmail').toLowerCase()
  const customerPhone = text(input, 'customerPhone')
  if (
    customerName.length > 120 ||
    customerPhone.length > 40 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
  ) {
    throw new BusinessRuleError('Enter valid customer contact details.')
  }
  const address = {
    recipientName: text(input, 'recipientName'),
    shippingPhone: text(input, 'shippingPhone'),
    province: text(input, 'province'),
    city: text(input, 'city'),
    barangay: text(input, 'barangay'),
    streetAddress: text(input, 'streetAddress'),
    postalCode: optionalText(input, 'postalCode') ?? null,
    landmark: optionalText(input, 'landmark') ?? null,
  }
  if (
    address.recipientName.length > 120 ||
    address.shippingPhone.length > 40 ||
    address.province.length > 100 ||
    address.city.length > 100 ||
    address.barangay.length > 100 ||
    (address.postalCode && address.postalCode.length > 20) ||
    (address.landmark && address.landmark.length > 160)
  ) {
    throw new BusinessRuleError('One or more delivery address fields are too long.')
  }
  const paymentMethod = text(input, 'paymentMethod')
  if (!['cod', 'gcash', 'maya', 'maribank'].includes(paymentMethod)) {
    throw new BusinessRuleError('Choose a supported payment method.')
  }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    throw new BusinessRuleError('Add at least one item to the TikTok order.')
  }
  const quantities = new Map<number, number>()
  for (const raw of input.items) {
    if (!raw || typeof raw !== 'object')
      throw new BusinessRuleError('A TikTok order item is invalid.')
    const item = raw as Input
    const variantId = positiveId(item.variantId, 'product variant')
    const quantity = integer(item, 'quantity')
    if (quantity <= 0 || quantity > 99 || quantities.has(variantId)) {
      throw new BusinessRuleError('Each TikTok variant must have a unique quantity from 1 to 99.')
    }
    quantities.set(variantId, quantity)
  }
  const existing = await tx`
    select 1 from public.customer_orders
    where source = 'tiktok-shop' and external_reference = ${externalReference}
  `
  if (existing.length)
    throw new BusinessRuleError('That TikTok order reference is already recorded.')
  const zones = await tx<{ zone_id: number; fee: string | number }[]>`
    select z.zone_id, z.shipping_fee as fee
    from public.shipping_zone_provinces p
    join public.shipping_zones z on z.zone_id = p.zone_id
    where lower(trim(p.province_name)) = lower(trim(${address.province}))
      and z.active = true and z.shipping_fee is not null
    limit 1
  `
  const zone = zones[0]
  if (!zone)
    throw new BusinessRuleError('There is no active shipping rate for the delivery province.')
  const variants = await tx<
    {
      variant_id: number
      product_name: string
      sku: string
      size: string
      color: string
      price: string | number
    }[]
  >`
    select v.variant_id, p.product_name, v.sku, v.size, v.color, v.price
    from public.product_variants v
    join public.products p on p.product_id = v.product_id
    where v.variant_id = any(${[...quantities.keys()].sort((a, b) => a - b)})
      and v.active = true
    order by v.variant_id
    for update of v
  `
  if (variants.length !== quantities.size)
    throw new BusinessRuleError('One or more selected variants are unavailable.')
  const warehouseId = warehouseIdFor(input)
  for (const variant of variants) {
    const stock = await lockStock(tx, variant.variant_id, warehouseId)
    const reservations = await tx<{ reserved: string | number }[]>`
      select coalesce(sum(oi.quantity), 0) as reserved
      from public.customer_order_items oi
      join public.customer_orders o on o.order_id = oi.order_id
      where oi.variant_id = ${variant.variant_id}
        and o.warehouse_id = ${warehouseId}
        and o.status in ('pending_review', 'accepted', 'preparing')
    `
    assertStockAvailable(
      stock,
      Number(reservations[0]?.reserved ?? 0),
      quantities.get(variant.variant_id)!,
    )
  }
  const totals = calculateOrderTotals(
    variants.map((variant) => ({
      quantity: quantities.get(variant.variant_id)!,
      unitPrice: Number(variant.price),
    })),
    Number(zone.fee),
  )
  const inserted = await tx<{ order_id: number; order_number: string }[]>`
    insert into public.customer_orders (
      source, external_reference, customer_name, customer_email, customer_phone,
      recipient_name, shipping_phone, province, city, barangay, street_address,
      postal_code, landmark, shipping_zone_id, shipping_fee, subtotal, total_amount,
      payment_method, payment_status, status, created_by, warehouse_id
    ) values (
      'tiktok-shop', ${externalReference}, ${customerName}, ${customerEmail}, ${customerPhone},
      ${address.recipientName}, ${address.shippingPhone}, ${address.province}, ${address.city},
      ${address.barangay}, ${address.streetAddress}, ${address.postalCode}, ${address.landmark},
      ${zone.zone_id}, ${totals.shippingFee}, ${totals.subtotal}, ${totals.total},
      ${paymentMethod}, 'pending', 'pending_review', ${user!.id}::uuid, ${warehouseId}
    ) returning order_id, order_number
  `
  const order = inserted[0]
  await tx`
    insert into public.payment_transactions
      (order_id, provider, provider_payment_id, amount, currency, method, status)
    values (
      ${order.order_id}, 'simulated-payment', ${`tiktok-${order.order_number}`},
      ${totals.total}, 'PHP', ${paymentMethod}, 'pending'
    )
    on conflict (provider, provider_payment_id) do nothing
  `
  for (const variant of variants) {
    await tx`
      insert into public.customer_order_items
        (order_id, variant_id, product_name, sku, size, color, quantity, unit_price)
      values (
        ${order.order_id}, ${variant.variant_id}, ${variant.product_name}, ${variant.sku},
        ${variant.size}, ${variant.color}, ${quantities.get(variant.variant_id)!}, ${Number(variant.price)}
      )
    `
  }
  await tx`
    insert into public.customer_order_events
      (order_id, to_status, actor_type, actor_staff_id, note)
    values (${order.order_id}, 'pending_review', 'staff', ${user!.id}::uuid, 'Manually entered TikTok Shop order')
  `
  await tx`
    insert into public.operations_notifications
      (target_roles, title, message, entity_type, entity_id, created_by)
    values (
      ARRAY['sales', 'manager', 'administrator'], 'TikTok Shop order needs review',
      ${`${order.order_number} · ${externalReference} · ${customerName}`},
      'customer_order', ${order.order_id}, ${user!.id}::uuid
    )
  `
  return { id: String(order.order_id), number: order.order_number, total: totals.total }
}

async function createCustomerReturn(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['sales', 'manager'])
  const orderId = positiveId(input.orderId, 'customer order')
  const reason = text(input, 'reason')
  if (reason.length > 500)
    throw new BusinessRuleError('Return reason must be 500 characters or fewer.')
  const condition = optionalText(input, 'condition') ?? 'other'
  if (!['new', 'damaged', 'wrong_item', 'scam', 'missing_parts', 'other'].includes(condition)) {
    throw new BusinessRuleError('Choose a valid return condition.')
  }
  const customerMessage = optionalText(input, 'customerMessage')
  if (customerMessage && customerMessage.length > 500)
    throw new BusinessRuleError('Return message must be 500 characters or fewer.')
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    throw new BusinessRuleError('Select at least one order item to return.')
  }
  const requested = new Map<number, number>()
  for (const raw of input.items) {
    if (!raw || typeof raw !== 'object') throw new BusinessRuleError('A return item is invalid.')
    const item = raw as Input
    const orderItemId = positiveId(item.orderItemId, 'order item')
    const quantity = integer(item, 'quantity')
    if (requested.has(orderItemId))
      throw new BusinessRuleError('Each order item can be entered only once.')
    requested.set(orderItemId, quantity)
  }
  const orders = await tx<
    { order_id: number; order_number: string; status: string; delivered_at: Date | string | null }[]
  >`
    select order_id, order_number, status, delivered_at
    from public.customer_orders
    where order_id = ${orderId}
    for update
  `
  const order = orders[0]
  if (!order) throw new BusinessRuleError('That customer order was not found.')
  if (
    order.status !== 'delivered' ||
    !order.delivered_at ||
    !isWithinReturnWindow(order.delivered_at, new Date())
  ) {
    throw new BusinessRuleError('Returns can only be recorded within 7 days of delivery.')
  }
  const lines = await tx<{ order_item_id: number; quantity: number; requested: string | number }[]>`
    select
      oi.order_item_id,
      oi.quantity,
      coalesce((
        select sum(ri.quantity_requested)
        from public.customer_return_items ri
        join public.customer_return_requests r on r.return_id = ri.return_id
        where ri.order_item_id = oi.order_item_id and r.status <> 'declined'
      ), 0) as requested
    from public.customer_order_items oi
    where oi.order_id = ${orderId}
      and oi.order_item_id = any(${[...requested.keys()]})
    order by oi.order_item_id
    for update
  `
  if (lines.length !== requested.size) {
    throw new BusinessRuleError('One or more selected items do not belong to this order.')
  }
  for (const line of lines) {
    assertReturnQuantity(line.quantity, Number(line.requested), requested.get(line.order_item_id)!)
  }
  const returns = await tx<{ return_id: number; return_number: string }[]>`
    insert into public.customer_return_requests
      (order_id, reason, condition, customer_message, requested_by)
    values (${orderId}, ${reason}, ${condition}, ${customerMessage ?? null}, ${user!.id}::uuid)
    returning return_id, return_number
  `
  const returnRequest = returns[0]
  for (const [orderItemId, quantity] of requested) {
    await tx`
      insert into public.customer_return_items (return_id, order_item_id, quantity_requested)
      values (${returnRequest.return_id}, ${orderItemId}, ${quantity})
    `
  }
  await tx`
    insert into public.operations_notifications
      (target_roles, title, message, entity_type, entity_id, created_by)
    values (
      ARRAY['sales', 'manager', 'administrator'], 'Customer return needs review',
      ${`${returnRequest.return_number} · ${order.order_number}`},
      'return', ${returnRequest.return_id}, ${user!.id}::uuid
    )
  `
  return { id: String(returnRequest.return_id), number: returnRequest.return_number }
}

async function decideCustomerReturn(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['sales', 'manager'])
  const returnId = positiveId(input.returnId, 'return')
  const decision = text(input, 'decision')
  if (!['approve', 'decline'].includes(decision)) {
    throw new BusinessRuleError('Choose approve or decline.')
  }
  const note = optionalText(input, 'note')
  if (note && note.length > 300)
    throw new BusinessRuleError('Decision notes must be 300 characters or fewer.')
  const rows = await tx<{ return_number: string; status: string }[]>`
    select return_number, status from public.customer_return_requests
    where return_id = ${returnId} for update
  `
  const request = rows[0]
  if (!request) throw new BusinessRuleError('That return was not found.')
  if (request.status !== 'pending_review') {
    throw new BusinessRuleError('Only a pending return can be decided.')
  }
  if (decision === 'approve') {
    await tx`
      update public.customer_return_items
      set quantity_approved = quantity_requested
      where return_id = ${returnId}
    `
  }
  const status = decision === 'approve' ? 'approved' : 'declined'
  await tx`
    update public.customer_return_requests
    set status = ${status}, decision_note = ${note ?? null},
      decision_by = ${user!.id}::uuid, decided_at = now(), updated_at = now()
    where return_id = ${returnId}
  `
  if (decision === 'approve') {
    await tx`
      insert into public.operations_notifications
        (target_roles, title, message, entity_type, entity_id, created_by)
      values (
        ARRAY['inventory', 'manager', 'administrator'], 'Return ready for inspection',
        ${`${request.return_number} approved and awaiting physical inspection`},
        'return', ${returnId}, ${user!.id}::uuid
      )
    `
  }
  return { id: String(returnId), status }
}

async function inspectCustomerReturn(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['inventory', 'manager'])
  const returnId = positiveId(input.returnId, 'return')
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    throw new BusinessRuleError('Enter inspection quantities for the returned items.')
  }
  const requests = await tx<{ return_number: string; status: string }[]>`
    select return_number, status from public.customer_return_requests
    where return_id = ${returnId} for update
  `
  const returnRequest = requests[0]
  if (!returnRequest) throw new BusinessRuleError('That return was not found.')
  if (!['approved', 'partially_received'].includes(returnRequest.status)) {
    throw new BusinessRuleError('Only an approved return can be inspected.')
  }
  let allReceived = true
  for (const raw of input.items) {
    if (!raw || typeof raw !== 'object')
      throw new BusinessRuleError('An inspection item is invalid.')
    const item = raw as Input
    const returnItemId = positiveId(item.returnItemId, 'return item')
    const received = nonnegativeInteger(item, 'received')
    const resalable = nonnegativeInteger(item, 'resalable')
    const notes = optionalText(item, 'conditionNotes')
    if (notes && notes.length > 500)
      throw new BusinessRuleError('Condition notes must be 500 characters or fewer.')
    const rows = await tx<
      {
        order_item_id: number
        variant_id: number
        warehouse_id: number
        quantity_approved: number
        quantity_received: number
        quantity_resalable: number
      }[]
    >`
      select ri.order_item_id, oi.variant_id, o.warehouse_id, ri.quantity_approved,
        ri.quantity_received, ri.quantity_resalable
      from public.customer_return_items ri
      join public.customer_return_requests rr on rr.return_id = ri.return_id
      join public.customer_order_items oi on oi.order_item_id = ri.order_item_id
      join public.customer_orders o on o.order_id = rr.order_id
      where ri.return_item_id = ${returnItemId} and ri.return_id = ${returnId}
      for update of ri
    `
    const line = rows[0]
    if (!line) throw new BusinessRuleError('An inspection item does not belong to this return.')
    assertResalableQuantity(received, resalable)
    if (line.quantity_received + received > line.quantity_approved) {
      throw new BusinessRuleError('Received quantity cannot exceed the approved return quantity.')
    }
    if (received === 0 && !notes) continue
    await tx`
      update public.customer_return_items
      set quantity_received = quantity_received + ${received},
        quantity_resalable = quantity_resalable + ${resalable},
        condition_notes = coalesce(${notes ?? null}, condition_notes)
      where return_item_id = ${returnItemId}
    `
    if (resalable > 0) {
      await lockStock(tx, line.variant_id, line.warehouse_id)
      await saveStock(
        tx,
        line.variant_id,
        line.warehouse_id,
        'RETURN',
        resalable,
        remark('Customer return inspected and resalable', returnRequest.return_number),
        user!.id,
      )
    }
  }
  const totals = await tx<{ complete: boolean }[]>`
    select bool_and(quantity_received >= quantity_approved) as complete
    from public.customer_return_items
    where return_id = ${returnId}
  `
  allReceived = Boolean(totals[0]?.complete)
  const status = allReceived ? 'awaiting_refund' : 'partially_received'
  await tx`
    update public.customer_return_requests
    set status = ${status}, updated_at = now()
    where return_id = ${returnId}
  `
  if (allReceived) {
    await tx`
      insert into public.operations_notifications
        (target_roles, title, message, entity_type, entity_id, created_by)
      values (
        ARRAY['sales', 'manager', 'administrator'], 'Return ready for refund',
        ${`${returnRequest.return_number} inspected and awaiting refund`},
        'return', ${returnId}, ${user!.id}::uuid
      )
    `
  }
  return { id: String(returnId), status }
}

async function refundCustomerReturn(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['sales', 'manager'])
  const returnId = positiveId(input.returnId, 'return')
  const amount = nonnegativeNumber(input, 'refundAmount')
  const reference = text(input, 'refundReference')
  if (reference.length > 160)
    throw new BusinessRuleError('Refund reference must be 160 characters or fewer.')
  const rows = await tx<{ order_id: number; return_number: string; status: string }[]>`
    select order_id, return_number, status
    from public.customer_return_requests where return_id = ${returnId} for update
  `
  const request = rows[0]
  if (!request) throw new BusinessRuleError('That return was not found.')
  if (request.status !== 'awaiting_refund') {
    throw new BusinessRuleError('Only a fully inspected return can be refunded.')
  }
  const approved = await tx<{ value: string | number }[]>`
    select coalesce(sum(ri.quantity_approved * oi.unit_price), 0) as value
    from public.customer_return_items ri
    join public.customer_order_items oi on oi.order_item_id = ri.order_item_id
    where ri.return_id = ${returnId}
  `
  const maxRefund = Number(approved[0]?.value ?? 0)
  if (amount <= 0 || amount > maxRefund) {
    throw new BusinessRuleError(
      `Enter a refund greater than zero and no more than ${maxRefund.toFixed(2)}.`,
    )
  }
  await tx`
    update public.customer_return_requests
    set status = 'refunded', refund_amount = ${amount},
      refund_reference = ${reference}, refunded_by = ${user!.id}::uuid,
      refunded_at = now(), updated_at = now()
    where return_id = ${returnId}
  `
  await tx`
    update public.customer_orders
    set refund_amount = refund_amount + ${amount},
      payment_status = case
        when refund_amount + ${amount} >= total_amount then 'refunded'
        else 'refund_due'
      end,
      updated_at = now()
    where order_id = ${request.order_id}
  `
  return { id: String(returnId), amount, reference }
}

async function advanceCustomerReturn(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['inventory', 'manager', 'sales'])
  const returnId = positiveId(input.returnId, 'return')
  const next = text(input, 'nextStatus')
  const allowed = [
    'picked_up',
    'in_transit_to_port',
    'in_transit',
    'heading_to_destination',
    'out_for_return',
  ]
  if (!allowed.includes(next)) throw new BusinessRuleError('Choose a valid return status.')
  const rows = await tx<{ status: string }[]>`
    select status from public.customer_return_requests where return_id = ${returnId} for update
  `
  if (!rows[0]) throw new BusinessRuleError('That return was not found.')
  if (['declined', 'refunded', 'restocked', 'replacement_shipped'].includes(rows[0].status)) {
    throw new BusinessRuleError('This return is already closed.')
  }
  await tx`
    update public.customer_return_requests
    set status = ${next},
        return_courier_name = coalesce(${optionalText(input, 'courierName') ?? null}, return_courier_name),
        return_tracking_number = coalesce(${optionalText(input, 'trackingNumber') ?? null}, return_tracking_number),
        updated_at = now()
    where return_id = ${returnId}
  `
  return { id: String(returnId), status: next }
}

async function receiveCustomerReturn(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['inventory', 'manager'])
  const returnId = positiveId(input.returnId, 'return')
  const requests = await tx<
    { order_id: number; status: string; resolution: string; return_number: string }[]
  >`
    select order_id, status, resolution, return_number
    from public.customer_return_requests where return_id = ${returnId} for update
  `
  const request = requests[0]
  if (!request) throw new BusinessRuleError('That return was not found.')
  if (['declined', 'refunded', 'restocked', 'replacement_shipped'].includes(request.status)) {
    throw new BusinessRuleError('This return is already closed.')
  }

  const lines = await tx<
    {
      return_item_id: number
      quantity_approved: number
      variant_id: number
      warehouse_id: number
    }[]
  >`
    select ri.return_item_id, ri.quantity_approved, oi.variant_id, o.warehouse_id
    from public.customer_return_items ri
    join public.customer_order_items oi on oi.order_item_id = ri.order_item_id
    join public.customer_orders o on o.order_id = ri.order_id
    where ri.return_id = ${returnId}
    order by ri.return_item_id
    for update of ri
  `
  if (!lines.length) throw new BusinessRuleError('This return has no items to receive.')

  const resalableMap = new Map<number, number>()
  if (Array.isArray(input.items)) {
    for (const raw of input.items) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Input
      resalableMap.set(positiveId(item.returnItemId, 'return item'), nonnegativeInteger(item, 'resalable'))
    }
  }

  const returnsLocation = await tx<{ warehouse_id: number }[]>`
    select warehouse_id from public.warehouses where warehouse_code = 'RETURNS' limit 1
  `
  const returnsWarehouseId = returnsLocation[0]?.warehouse_id

  for (const line of lines) {
    const approved = line.quantity_approved
    if (approved <= 0) continue
    const resalable = resalableMap.get(line.return_item_id) ?? approved
    if (resalable > approved) {
      throw new BusinessRuleError('Resalable quantity cannot exceed the approved quantity.')
    }
    await lockStock(tx, line.variant_id, line.warehouse_id)
    if (resalable > 0) {
      await saveStock(
        tx,
        line.variant_id,
        line.warehouse_id,
        'RETURN',
        resalable,
        remark('Customer return received', request.return_number),
        user!.id,
      )
    }
    const damaged = approved - resalable
    if (damaged > 0 && returnsWarehouseId) {
      await lockStock(tx, line.variant_id, returnsWarehouseId)
      await saveStock(
        tx,
        line.variant_id,
        returnsWarehouseId,
        'RETURN',
        damaged,
        remark('Damaged return to quarantine', request.return_number),
        user!.id,
      )
    }
    await tx`
      update public.customer_return_items
      set quantity_received = quantity_received + ${approved},
        quantity_resalable = quantity_resalable + ${resalable}
      where return_item_id = ${line.return_item_id}
    `
  }

  await tx`
    update public.customer_return_requests
    set status = 'restocked', received_at = now(), restocked_at = now(), updated_at = now()
    where return_id = ${returnId}
  `

  if (['exchange', 'replacement'].includes(request.resolution)) {
    await tx`
      update public.customer_orders
      set status = 'accepted', status_updated_at = now(), updated_at = now()
      where order_id = ${request.order_id} and status = 'delivered'
    `
    await tx`
      insert into public.customer_order_events
        (order_id, from_status, to_status, actor_type, actor_staff_id, note)
      values (
        ${request.order_id}, 'delivered', 'accepted', 'staff', ${user!.id}::uuid,
        ${`Re-opened for ${request.resolution} after return ${request.return_number}`}
      )
    `
    // Suggest replenishment in Planning for the returned variant(s).
    const planRows = await tx<{ plan_id: number }[]>`
      select plan_id from public.plans where plan_name = 'Replacement suggestions' limit 1
    `
    let planId = planRows[0]?.plan_id
    if (!planId) {
      const created = await tx<{ plan_id: number }[]>`
        insert into public.plans (plan_name, status, notes)
        values ('Replacement suggestions', 'active', 'Auto-created from customer replacements')
        returning plan_id
      `
      planId = created[0].plan_id
    }
    for (const line of lines) {
      if (line.quantity_approved <= 0) continue
      const existingItem = await tx<{ plan_item_id: number }[]>`
        select plan_item_id from public.plan_items
        where plan_id = ${planId} and variant_id = ${line.variant_id}
        limit 1
      `
      if (existingItem[0]) {
        await tx`
          update public.plan_items
          set planned_quantity = planned_quantity + ${line.quantity_approved}
          where plan_item_id = ${existingItem[0].plan_item_id}
        `
      } else {
        await tx`
          insert into public.plan_items (plan_id, variant_id, planned_quantity, reason)
          values (
            ${planId}, ${line.variant_id}, ${line.quantity_approved},
            ${`Replacement from ${request.return_number}`}
          )
        `
      }
    }
  } else {
    await tx`
      update public.customer_orders
      set status = 'returned', status_updated_at = now(), updated_at = now()
      where order_id = ${request.order_id} and status = 'delivered'
    `
  }
  return { id: String(returnId), status: 'restocked', resolution: request.resolution }
}

const PO_TRANSITIONS: Record<
  string,
  { from: string[]; to: string; roles: StaffRole[]; setsApprover?: boolean }
> = {
  submit: { from: ['Draft'], to: 'Pending Approval', roles: ['procurement', 'manager'] },
  approve: {
    from: ['Pending Approval'],
    to: 'Approved',
    roles: ['manager'],
    setsApprover: true,
  },
  reject: { from: ['Pending Approval'], to: 'Draft', roles: ['manager'] },
  order: { from: ['Approved'], to: 'Ordered', roles: ['procurement', 'manager'] },
}

async function decidePurchaseOrder(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  const purchaseOrderId = Number(text(input, 'purchaseOrderId'))
  const action = text(input, 'decision')
  if (!Number.isInteger(purchaseOrderId)) {
    throw new BusinessRuleError('Choose a valid purchase order.')
  }

  const transition = PO_TRANSITIONS[action]
  if (!transition) throw new BusinessRuleError('Unknown purchase-order action.')
  requireRole(user!.role as StaffRole, transition.roles)

  const orders = await tx<{ purchase_order_id: number; status: string; po_number: string }[]>`
    select purchase_order_id, status, po_number
    from public.purchase_orders
    where purchase_order_id = ${purchaseOrderId}
    for update
  `
  const po = orders[0]
  if (!po) throw new BusinessRuleError('That purchase order was not found.')
  if (!transition.from.includes(po.status)) {
    throw new BusinessRuleError(`A ${po.status.toLowerCase()} order cannot be ${action}d.`)
  }

  if (transition.setsApprover) {
    await tx`
      update public.purchase_orders
      set status = ${transition.to}, approved_by = ${user!.id}::uuid
      where purchase_order_id = ${purchaseOrderId}
    `
  } else {
    await tx`
      update public.purchase_orders
      set status = ${transition.to}
      where purchase_order_id = ${purchaseOrderId}
    `
  }
  const targetRoles =
    transition.to === 'Pending Approval'
      ? ['manager', 'administrator']
      : transition.to === 'Ordered'
        ? ['inventory', 'manager', 'administrator']
        : ['procurement', 'manager', 'administrator']
  await tx`
    insert into public.operations_notifications
      (target_roles, title, message, entity_type, entity_id, created_by)
    values (
      ${targetRoles}, 'Purchase order updated',
      ${`${po.po_number} · ${transition.to}`},
      'purchase_order', ${purchaseOrderId}, ${user!.id}::uuid
    )
  `
  return { purchaseOrderId: String(purchaseOrderId), status: transition.to, number: po.po_number }
}

async function createPurchaseOrder(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['procurement', 'manager'])
  const supplierId = Number(text(input, 'supplierId'))
  const poNumber =
    optionalText(input, 'poNumber') ??
    `PO-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${String(Date.now()).slice(-4)}`

  if (!Number.isInteger(supplierId)) throw new BusinessRuleError('Choose a supplier.')
  const suppliers = await tx<{ status: string }[]>`
    select status
    from public.suppliers
    where supplier_id = ${supplierId}
    for key share
  `
  if (!suppliers.length) throw new BusinessRuleError('That supplier was not found.')
  if (suppliers[0].status !== 'Active') {
    throw new BusinessRuleError('Choose an active supplier for a new purchase order.')
  }

  const rawItems: Input[] =
    Array.isArray(input.items) && input.items.length
      ? input.items.map((raw) => {
          if (!raw || typeof raw !== 'object')
            throw new BusinessRuleError('A purchase-order line is invalid.')
          return raw as Input
        })
      : [
          {
            variantId: text(input, 'variantId'),
            quantity: integer(input, 'quantity'),
            unitCost: nonnegativeNumber(input, 'unitCost'),
          },
        ]
  if (rawItems.length > 50) throw new BusinessRuleError('Add 50 or fewer items to a purchase order.')

  const seen = new Set<number>()
  const lines: { variantId: number; sku: string; quantity: number; unitCost: number }[] = []
  for (const item of rawItems) {
    const variantKey = text(item, 'variantId')
    const quantity = integer(item, 'quantity')
    const unitCost = nonnegativeNumber(item, 'unitCost')
    if (quantity <= 0) throw new BusinessRuleError('Ordered quantity must be positive.')
    const variant = await loadVariant(tx, variantKey)
    if (seen.has(variant.variant_id)) {
      throw new BusinessRuleError('Each variant can appear only once in a purchase order.')
    }
    seen.add(variant.variant_id)
    const owners = await tx<{ supplier_id: number | null }[]>`
      select supplier_id from public.products where product_id = ${variant.product_id}
    `
    if (owners[0]?.supplier_id != null && Number(owners[0].supplier_id) !== supplierId) {
      throw new BusinessRuleError('This product is assigned exclusively to another supplier.')
    }
    const supplierCatalog = await tx`
      select 1
      from public.supplier_products
      where supplier_id = ${supplierId} and variant_id = ${variant.variant_id}
      for key share
    `
    if (!supplierCatalog.length) {
      throw new BusinessRuleError("Choose a variant listed in this supplier's catalog.")
    }
    lines.push({ variantId: variant.variant_id, sku: variant.sku, quantity, unitCost })
  }

  const existing = await tx`
    select 1 from public.purchase_orders where po_number = ${poNumber}
  `
  if (existing.length) throw new BusinessRuleError('That PO number is already in use.')

  const orderRows = await tx<{ purchase_order_id: number }[]>`
    insert into public.purchase_orders (po_number, supplier_id, created_by, status)
    values (${poNumber}, ${supplierId}, ${user!.id}::uuid, 'Draft')
    returning purchase_order_id
  `
  const purchaseOrderId = orderRows[0].purchase_order_id
  for (const line of lines) {
    await tx`
      insert into public.purchase_order_items
        (purchase_order_id, variant_id, quantity_ordered, unit_cost)
      values (${purchaseOrderId}, ${line.variantId}, ${line.quantity}, ${line.unitCost})
    `
  }
  return {
    purchaseOrderId: String(purchaseOrderId),
    number: poNumber,
    sku: lines[0].sku,
    itemCount: lines.length,
  }
}

async function receiveItem(input: Input, user: Awaited<ReturnType<typeof getCurrentUser>>, tx: Tx) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const poItemId = Number(text(input, 'purchaseOrderItemId'))
  const quantity = integer(input, 'quantity')
  const receiptNumber = optionalText(input, 'receiptNumber') ?? `RCPT-${Date.now()}`
  if (!Number.isInteger(poItemId)) {
    throw new BusinessRuleError('Choose a valid purchase-order line.')
  }

  const items = await tx<
    {
      po_item_id: number
      purchase_order_id: number
      variant_id: number
      quantity_ordered: number
    }[]
  >`
    select po_item_id, purchase_order_id, variant_id, quantity_ordered
    from public.purchase_order_items
    where po_item_id = ${poItemId}
  `
  const item = items[0]
  if (!item) throw new BusinessRuleError('That purchase-order line was not found.')

  const orders = await tx<{ status: string; po_number: string; warehouse_id: number }[]>`
    select status, po_number, warehouse_id from public.purchase_orders
    where purchase_order_id = ${item.purchase_order_id}
    for update
  `
  const order = orders[0]
  if (!order) throw new BusinessRuleError('That purchase order was not found.')
  if (!['Ordered', 'Partially Received'].includes(order.status)) {
    throw new BusinessRuleError(
      'Only Ordered or Partially Received purchase orders can receive deliveries. Mark the PO as ordered first.',
    )
  }

  const receivedRows = await tx<{ received: string | number }[]>`
    select coalesce(sum(quantity_received), 0) as received
    from public.po_receipts
    where po_item_id = ${poItemId} and status = 'Accepted'
  `
  const alreadyReceived = Number(receivedRows[0].received)
  const next = receivePurchaseOrderItem(Number(item.quantity_ordered), alreadyReceived, quantity)
  const variant = await loadVariant(tx, String(item.variant_id), order.warehouse_id)
  const current = await lockStock(tx, variant.variant_id, order.warehouse_id)
  const stock = current + quantity

  await tx`
    insert into public.po_receipts (po_item_id, received_by, quantity_received, status)
    values (${poItemId}, ${user!.id}::uuid, ${quantity}, 'Accepted')
  `
  // Log discrepancy if received quantity differs from ordered quantity
  const expected = item.quantity_ordered
  const received = next.received
  if (received !== expected) {
    await tx`
      insert into public.discrepancy_log (po_id, expected_qty, received_qty, noted_by, created_at)
      values (${item.purchase_order_id}, ${expected}, ${received}, ${user!.id}::uuid, now())
    `
  }
  await saveStock(
    tx,
    variant.variant_id,
    order.warehouse_id,
    'RECEIPT',
    quantity,
    remark('Goods received against purchase order', receiptNumber),
    user!.id,
  )

  const siblings = await tx<{ quantity_ordered: number; received: string | number }[]>`
    select
      poi.quantity_ordered,
      coalesce((
        select sum(r.quantity_received)
        from public.po_receipts r
        where r.po_item_id = poi.po_item_id and r.status = 'Accepted'
      ), 0) as received
    from public.purchase_order_items poi
    where poi.purchase_order_id = ${item.purchase_order_id}
  `
  const complete = siblings.every((line) => Number(line.received) >= Number(line.quantity_ordered))
  await tx`
    update public.purchase_orders
    set status = ${complete ? 'Received' : 'Partially Received'}
    where purchase_order_id = ${item.purchase_order_id}
  `
  const nextStatus = complete ? 'Received' : 'Partially Received'
  await tx`
    insert into public.operations_notifications
      (target_roles, title, message, entity_type, entity_id, created_by)
    values (
      ARRAY['procurement', 'manager', 'administrator'],
      'Purchase order receipt updated',
      ${`${orders[0].po_number} · ${nextStatus}`},
      'purchase_order', ${item.purchase_order_id}, ${user!.id}::uuid
    )
  `
  return {
    purchaseOrderItemId: String(poItemId),
    receiptNumber,
    stock,
    received: next.received,
    outstanding: next.outstanding,
    poStatus: nextStatus,
  }
}

async function stockIn(input: Input, user: Awaited<ReturnType<typeof getCurrentUser>>, tx: Tx) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager', 'production'])
  const quantity = integer(input, 'quantity')
  const reference = text(input, 'reference')
  const variant = await verifyStockInTargets(
    input,
    tx,
    text(input, 'productId'),
    text(input, 'size'),
  )
  return recordStockIn(tx, user, variant, quantity, reference, warehouseIdFor(input))
}

async function stockInFromQr(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager', 'production'])
  const parsed = parseInventoryQr(text(input, 'qrPayload'))
  const variant = await verifyStockInTargets(
    { productId: parsed.product, size: parsed.size },
    tx,
    parsed.product,
    parsed.size,
  )
  const reference =
    typeof input.reference === 'string' && input.reference.trim()
      ? input.reference.trim()
      : `QR-${Date.now()}`
  return recordStockIn(
    tx,
    user,
    variant,
    parsed.quantity,
    reference,
    warehouseIdFor(input),
  )
}

async function stockOutFromQr(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager', 'production'])
  const parsed = parseInventoryQr(text(input, 'qrPayload'))
  const warehouseId = warehouseIdFor(input)
  const variant = await loadVariant(tx, parsed.variant, warehouseId)
  const current = await lockStock(tx, variant.variant_id, warehouseId)
  const balance = adjustStock(current, -parsed.quantity, 'QR stock out')
  const reference =
    typeof input.reference === 'string' && input.reference.trim()
      ? input.reference.trim()
      : `QR-OUT-${Date.now()}`
  await saveStock(
    tx,
    variant.variant_id,
    warehouseId,
    'ADJUSTMENT',
    -parsed.quantity,
    remark('QR stock out', reference),
    user!.id,
  )
  return {
    variantId: String(variant.variant_id),
    sku: variant.sku,
    quantity: parsed.quantity,
    balance,
  }
}

async function verifyStockInTargets(input: Input, tx: Tx, productReference: string, size: string) {
  const variantIdInput = typeof input.variantId === 'string' ? input.variantId.trim() : ''
  if (!variantIdInput) throw new BusinessRuleError('Choose the variant to receive stock for.')
  const variant = await loadVariant(tx, variantIdInput)
  const keys = [String(variant.product_id), variant.product_name.toLowerCase()].map((value) =>
    value.toLowerCase(),
  )
  if (!keys.includes(productReference.toLowerCase())) {
    throw new BusinessRuleError('The product does not match the selected variant.')
  }
  if (variant.size.toLowerCase() !== size.toLowerCase()) {
    throw new BusinessRuleError('The size does not match the selected variant.')
  }
  return variant
}

async function recordStockIn(
  tx: Tx,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  variant: VariantRow,
  quantity: number,
  reference: string,
  warehouseId = DEFAULT_WAREHOUSE_ID,
) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new BusinessRuleError('Stock-in quantity must be a positive whole number.')
  }
  const current = await lockStock(tx, variant.variant_id, warehouseId)
  const balance = current + quantity
  await saveStock(
    tx,
    variant.variant_id,
    warehouseId,
    'RECEIPT',
    quantity,
    remark('Stock received into inventory', reference),
    user!.id,
  )
  return {
    balance,
    warehouseId: String(warehouseId),
    product: variant.product_name,
    quantity,
    size: variant.size,
    sku: variant.sku,
  }
}

async function createProduct(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
  supplierId?: number,
) {
  requireRole(
    user!.role as StaffRole,
    supplierId === undefined
      ? ['administrator', 'inventory', 'manager']
      : ['administrator', 'inventory', 'procurement', 'manager'],
  )
  const name = text(input, 'name')
  const categoryId = Number(text(input, 'categoryId'))
  const description = optionalText(input, 'description')
  const audience = productAudience(input)

  if (!Number.isInteger(categoryId)) throw new BusinessRuleError('Choose a valid category.')
  const categories = await tx`
    select 1 from public.categories where category_id = ${categoryId}
  `
  if (!categories.length) throw new BusinessRuleError('That category was not found.')

  const duplicate = await tx`
    select 1 from public.products where lower(product_name) = ${name.toLowerCase()}
  `
  if (duplicate.length) throw new BusinessRuleError('That product name is already in use.')

  const rows =
    supplierId === undefined
      ? await tx<{ product_id: number }[]>`
          insert into public.products (category_id, product_name, description, audience)
          values (${categoryId}, ${name}, ${description ?? null}, ${audience.value})
          returning product_id
        `
      : await tx<{ product_id: number }[]>`
          insert into public.products (
            category_id, product_name, description, audience, supplier_id
          )
          values (${categoryId}, ${name}, ${description ?? null}, ${audience.value}, ${supplierId})
          returning product_id
        `
  return { id: String(rows[0].product_id), name }
}

async function createSupplierProduct(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'procurement', 'manager'])
  const supplierId = Number(text(input, 'supplierId'))
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
    throw new BusinessRuleError('Choose a valid supplier.')
  }
  const suppliers = await tx`
    select supplier_id
    from public.suppliers
    where supplier_id = ${supplierId}
    for key share
  `
  if (!suppliers.length) throw new BusinessRuleError('That supplier was not found.')

  const product = await createProduct(input, user, tx, supplierId)
  const created = await syncProductVariants(
    { productId: product.id, variants: input.variants, warehouseId: input.warehouseId },
    user,
    tx,
  )
  return { ...product, variants: created.variants }
}

async function updateProduct(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const productId = Number(text(input, 'productId'))
  const name = text(input, 'name')
  const categoryId = Number(text(input, 'categoryId'))
  const description = optionalText(input, 'description')
  const audience = productAudience(input)

  if (!Number.isInteger(productId) || productId <= 0) {
    throw new BusinessRuleError('Choose a valid product.')
  }
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    throw new BusinessRuleError('Choose a valid category.')
  }

  const categories = await tx`
    select 1 from public.categories where category_id = ${categoryId}
  `
  if (!categories.length) throw new BusinessRuleError('That category was not found.')

  const duplicate = await tx`
    select 1 from public.products
    where lower(product_name) = ${name.toLowerCase()} and product_id <> ${productId}
  `
  if (duplicate.length) throw new BusinessRuleError('That product name is already in use.')

  const rows = await tx<{ product_id: number }[]>`
    update public.products
    set category_id = ${categoryId},
      product_name = ${name},
      description = ${description ?? null},
      audience = case when ${audience.provided} then ${audience.value} else audience end
    where product_id = ${productId}
    returning product_id
  `
  if (!rows.length) throw new BusinessRuleError('That product was not found.')
  return { id: String(rows[0].product_id), name }
}

async function getProduct(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  const productId = Number(text(input, 'productId'))
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new BusinessRuleError('Choose a valid product.')
  }
  const rows = await tx<
    {
      product_id: number
      product_name: string
      category_name: string | null
      description: string | null
    }[]
  >`
    select p.product_id, p.product_name, c.category_name, p.description
    from public.products p
    left join public.categories c on c.category_id = p.category_id
    where p.product_id = ${productId}
  `
  const product = rows[0]
  if (!product) throw new BusinessRuleError('That product was not found.')

  const variants = await tx<
    {
      variant_id: number
      sku: string
      size: string
      color: string
      price: string | number
      available: string | number
    }[]
  >`
    select v.variant_id, v.sku, v.size, v.color, v.price,
      coalesce(sum(i.quantity_on_hand), 0) as available
    from public.product_variants v
    left join public.inventory i on i.variant_id = v.variant_id
    where v.product_id = ${productId}
    group by v.variant_id, v.sku, v.size, v.color, v.price
    order by v.variant_id
  `

  return {
    id: String(product.product_id),
    name: product.product_name,
    category: product.category_name ?? 'Uncategorized',
    description: product.description ?? '',
    sku: variants[0]?.sku ?? '',
    variants: variants.map((variant) => ({
      id: String(variant.variant_id),
      sku: variant.sku,
      price: Number(variant.price),
      available: Number(variant.available),
      color: variant.color,
      size: variant.size,
    })),
  }
}

async function createCategory(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const name = text(input, 'name')

  const duplicate = await tx`
    select 1 from public.categories where lower(category_name) = ${name.toLowerCase()}
  `
  if (duplicate.length) throw new BusinessRuleError('That category name is already in use.')

  const rows = await tx<{ category_id: number }[]>`
    insert into public.categories (category_name) values (${name}) returning category_id
  `
  return { id: String(rows[0].category_id), name }
}

async function createSupplier(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'procurement', 'manager'])
  const name = text(input, 'name')
  const contactPerson = optionalText(input, 'contactPerson') ?? null
  const contactDetails = text(input, 'contactDetails')
  const leadTimeDays = nonnegativeInteger(input, 'leadTimeDays')
  const status = text(input, 'status')
  if (name.length > 120 || contactDetails.length > 200 || (contactPerson?.length ?? 0) > 120) {
    throw new BusinessRuleError('Supplier details exceed the allowed length.')
  }
  if (status !== 'Active' && status !== 'Inactive') {
    throw new BusinessRuleError('Choose Active or Inactive for the supplier status.')
  }
  // Philippine address validation
  const province = optionalText(input, 'province')
  const city = optionalText(input, 'city')
  if (province && city && !isCityInProvince(province, city)) {
    throw new BusinessRuleError('Choose a valid city or municipality for the selected province.')
  }
  const duplicate = await tx`
    select 1
    from public.suppliers
    where lower(btrim(supplier_name)) = lower(${name})
  `
  if (duplicate.length) throw new BusinessRuleError('That supplier name is already in use.')

  const rows = await tx<{ supplier_id: number }[]>`
    insert into public.suppliers
      (supplier_name, contact_person, contact_details, lead_time_days, status, province, city)
    values (${name}, ${contactPerson}, ${contactDetails}, ${leadTimeDays}, ${status}, ${province ?? null}, ${city ?? null})
    returning supplier_id
  `
  return { id: String(rows[0].supplier_id), name, status }
}

async function upsertSupplierProduct(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'procurement', 'manager'])
  const supplierId = Number(text(input, 'supplierId'))
  const variantId = Number(text(input, 'variantId'))
  const supplierSku = optionalText(input, 'supplierSku') ?? null
  const unitCost = nonnegativeNumber(input, 'unitCost')
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
    throw new BusinessRuleError('Choose a valid supplier.')
  }
  if (!Number.isSafeInteger(variantId) || variantId <= 0) {
    throw new BusinessRuleError('Choose a valid product variant.')
  }
  if (supplierSku && supplierSku.length > 120) {
    throw new BusinessRuleError('Supplier SKU cannot exceed 120 characters.')
  }

  const suppliers = await tx`
    select supplier_id
    from public.suppliers
    where supplier_id = ${supplierId}
    for key share
  `
  if (!suppliers.length) throw new BusinessRuleError('That supplier was not found.')
  const variant = await loadVariant(tx, String(variantId))
  const owners = await tx<{ supplier_id: number | null }[]>`
    select supplier_id
    from public.products
    where product_id = ${variant.product_id}
    for key share
  `
  if (owners[0]?.supplier_id != null && Number(owners[0].supplier_id) !== supplierId) {
    throw new BusinessRuleError('This product is assigned exclusively to another supplier.')
  }
  const rows = await tx<{ supplier_product_id: number }[]>`
    insert into public.supplier_products
      (supplier_id, variant_id, supplier_sku, unit_cost)
    values (${supplierId}, ${variant.variant_id}, ${supplierSku}, ${unitCost})
    on conflict (supplier_id, variant_id) do update
      set supplier_sku = excluded.supplier_sku,
          unit_cost = excluded.unit_cost
    returning supplier_product_id
  `
  return {
    id: String(rows[0].supplier_product_id),
    supplierId: String(supplierId),
    variantId: String(variant.variant_id),
  }
}

async function deleteSupplierProduct(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'procurement', 'manager'])
  const supplierId = Number(text(input, 'supplierId'))
  const variantId = Number(text(input, 'variantId'))
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
    throw new BusinessRuleError('Choose a valid supplier.')
  }
  if (!Number.isSafeInteger(variantId) || variantId <= 0) {
    throw new BusinessRuleError('Choose a valid product variant.')
  }

  const variant = await loadVariant(tx, String(variantId))
  const owners = await tx<{ supplier_id: number | null }[]>`
    select supplier_id
    from public.products
    where product_id = ${variant.product_id}
    for update
  `
  const ownerId = owners[0]?.supplier_id
  if (ownerId != null) {
    if (Number(ownerId) !== supplierId) {
      throw new BusinessRuleError('This product is assigned exclusively to another supplier.')
    }
    const linkedVariants = await tx<{ count: number }[]>`
      select count(*)::integer as count
      from public.supplier_products sp
      join public.product_variants v on v.variant_id = sp.variant_id
      where sp.supplier_id = ${supplierId} and v.product_id = ${variant.product_id}
    `
    if (Number(linkedVariants[0]?.count ?? 0) <= 1) {
      throw new BusinessRuleError('At least one variant must remain linked to this supplier.')
    }
  }

  const rows = await tx<{ supplier_product_id: number }[]>`
    delete from public.supplier_products
    where supplier_id = ${supplierId} and variant_id = ${variantId}
    returning supplier_product_id
  `
  if (!rows.length) throw new BusinessRuleError('That supplier catalog item was not found.')
  return { id: String(rows[0].supplier_product_id), supplierId: String(supplierId) }
}

async function updateSupplier(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'procurement', 'manager'])
  const supplierId = Number(text(input, 'supplierId'))
  const name = text(input, 'name')
  const contactPerson = optionalText(input, 'contactPerson') ?? null
  const contactDetails = text(input, 'contactDetails')
  const leadTimeDays = nonnegativeInteger(input, 'leadTimeDays')
  const status = text(input, 'status')
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
    throw new BusinessRuleError('Choose a valid supplier.')
  }
  if (name.length > 120 || contactDetails.length > 200 || (contactPerson?.length ?? 0) > 120) {
    throw new BusinessRuleError('Supplier details exceed the allowed length.')
  }
  if (status !== 'Active' && status !== 'Inactive') {
    throw new BusinessRuleError('Choose Active or Inactive for the supplier status.')
  }
  // Philippine address validation
  const province = optionalText(input, 'province')
  const city = optionalText(input, 'city')
  if (province && city && !isCityInProvince(province, city)) {
    throw new BusinessRuleError('Choose a valid city or municipality for the selected province.')
  }
  const existing = await tx`
    select supplier_id
    from public.suppliers
    where supplier_id = ${supplierId}
    for update
  `
  if (!existing.length) throw new BusinessRuleError('That supplier was not found.')
  const duplicate = await tx`
    select 1
    from public.suppliers
    where supplier_id <> ${supplierId}
      and lower(btrim(supplier_name)) = lower(${name})
  `
  if (duplicate.length) throw new BusinessRuleError('That supplier name is already in use.')

  await tx`
    update public.suppliers
    set supplier_name = ${name},
        contact_person = ${contactPerson},
        contact_details = ${contactDetails},
        lead_time_days = ${leadTimeDays},
        status = ${status},
        province = ${province ?? null},
        city = ${city ?? null}
    where supplier_id = ${supplierId}
  `
  return { id: String(supplierId), name, status }
}

async function deleteSupplier(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'manager'])
  const supplierId = Number(text(input, 'supplierId'))
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
    throw new BusinessRuleError('Choose a valid supplier.')
  }
  const suppliers = await tx`
    select supplier_id
    from public.suppliers
    where supplier_id = ${supplierId}
    for update
  `
  if (!suppliers.length) throw new BusinessRuleError('That supplier was not found.')

  const references = await tx<{ has_purchase_orders: boolean; has_products: boolean }[]>`
    select
      exists(
        select 1 from public.purchase_orders where supplier_id = ${supplierId}
      ) as has_purchase_orders,
      exists(
        select 1 from public.supplier_products where supplier_id = ${supplierId}
      ) as has_products
  `
  if (references[0].has_purchase_orders || references[0].has_products) {
    throw new BusinessRuleError('This supplier has records. Deactivate it instead of deleting it.')
  }

  await tx`delete from public.suppliers where supplier_id = ${supplierId}`
  return { id: String(supplierId) }
}

async function setSupplierStatus(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'procurement', 'manager'])
  const supplierId = Number(text(input, 'supplierId'))
  const status = text(input, 'status')
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
    throw new BusinessRuleError('Choose a valid supplier.')
  }
  if (status !== 'Active' && status !== 'Inactive') {
    throw new BusinessRuleError('Choose Active or Inactive for the supplier status.')
  }
  const suppliers = await tx`
    select supplier_id
    from public.suppliers
    where supplier_id = ${supplierId}
    for update
  `
  if (!suppliers.length) throw new BusinessRuleError('That supplier was not found.')
  await tx`
    update public.suppliers
    set status = ${status}
    where supplier_id = ${supplierId}
  `
  return { id: String(supplierId), status }
}

async function getOrCreateSizeOption(tx: Tx, system: SizeSystem, name: string) {
  const sizeName = normalizeSizeLabel(system, name)
  if (sizeName.length > 80)
    throw new BusinessRuleError('Size names must be 80 characters or fewer.')

  const numericOrder =
    /^[0-9]+$/.test(sizeName) && Number.isSafeInteger(Number(sizeName))
      ? Math.min(Number(sizeName) * 10, 2_147_483_647)
      : ({ XS: 10, S: 20, M: 30, L: 40, XL: 50, XXL: 60 }[sizeName] ?? 0)
  const inserted = await tx<{ size_id: number; size_name: string }[]>`
    insert into public.sizes (size_system, size_name, sort_order)
    values (${system}, ${sizeName}, ${numericOrder})
    on conflict do nothing
    returning size_id, size_name
  `
  if (inserted.length) return { id: inserted[0].size_id, name: inserted[0].size_name }

  const existing = await tx<{ size_id: number; size_name: string }[]>`
    select size_id, size_name
    from public.sizes
    where size_system = ${system}
      and lower(btrim(size_name)) = lower(${sizeName})
    limit 1
  `
  if (!existing.length) throw new BusinessRuleError('Unable to find or create this size option.')
  return { id: existing[0].size_id, name: existing[0].size_name }
}

async function getOrCreateColor(tx: Tx, value: string) {
  const colorName = value.trim()
  if (colorName.length > 80)
    throw new BusinessRuleError('Color names must be 80 characters or fewer.')

  const inserted = await tx<{ color_id: number; color_name: string }[]>`
    insert into public.colors (color_name)
    values (${colorName})
    on conflict do nothing
    returning color_id, color_name
  `
  if (inserted.length) return { id: inserted[0].color_id, name: inserted[0].color_name }

  const existing = await tx<{ color_id: number; color_name: string }[]>`
    select color_id, color_name
    from public.colors
    where lower(btrim(color_name)) = lower(${colorName})
    limit 1
  `
  if (!existing.length) throw new BusinessRuleError('Unable to find or create this color.')
  return { id: existing[0].color_id, name: existing[0].color_name }
}

function readEquivalentSizes(input: Input) {
  const value = input.equivalents
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BusinessRuleError('Enter the size chart equivalents.')
  }
  return value as Record<string, unknown>
}

async function createSize(input: Input, user: Awaited<ReturnType<typeof getCurrentUser>>, tx: Tx) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const productId = Number(text(input, 'productId'))
  const requestedSystem = text(input, 'sizeSystem')
  const sizeNameInput = text(input, 'sizeName')
  const equivalents = readEquivalentSizes(input)

  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new BusinessRuleError('Choose a valid product.')
  }
  if (!isSizeSystem(requestedSystem)) throw new BusinessRuleError('Choose a supported size system.')

  const products = await tx<{ product_name: string; category_name: string }[]>`
    select p.product_name, c.category_name
    from public.products p
    join public.categories c on c.category_id = p.category_id
    where p.product_id = ${productId}
    for update of p
  `
  const product = products[0]
  if (!product) throw new BusinessRuleError('That product was not found.')
  const allowedSystems = sizeSystemsForCategory(product.category_name)
  if (!allowedSystems.includes(requestedSystem)) {
    throw new BusinessRuleError('Choose a size system that matches this product category.')
  }

  const sizeName = normalizeSizeLabel(requestedSystem, sizeNameInput)
  const duplicate = await tx`
    select 1
    from public.product_sizes ps
    join public.sizes s on s.size_id = ps.size_id
    where ps.product_id = ${productId}
      and s.size_system = ${requestedSystem}
      and lower(btrim(s.size_name)) = lower(${sizeName})
  `
  if (duplicate.length)
    throw new BusinessRuleError(`Size ${sizeName} already exists for this product.`)

  const sizeOption = await getOrCreateSizeOption(tx, requestedSystem, sizeName)
  const rows = await tx<{ product_size_id: number }[]>`
    insert into public.product_sizes (product_id, size_id)
    values (${productId}, ${sizeOption.id})
    returning product_size_id
  `
  const productSizeId = rows[0].product_size_id

  for (const [system, value] of Object.entries(equivalents)) {
    if (!isSizeSystem(system) || !allowedSystems.includes(system) || system === requestedSystem) {
      throw new BusinessRuleError('Choose valid alternate size systems for this product.')
    }
    if (typeof value !== 'string') {
      throw new BusinessRuleError('Size chart equivalents must be text.')
    }
    if (!value.trim()) continue
    const equivalent = await getOrCreateSizeOption(tx, system, value)
    await tx`
      insert into public.product_size_equivalents (product_size_id, size_system, size_id)
      values (${productSizeId}, ${system}, ${equivalent.id})
    `
  }

  return {
    id: String(productSizeId),
    productId: String(productId),
    size: sizeOption.name,
    sizeSystem: requestedSystem,
  }
}

async function updateSizeChart(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const productSizeId = Number(text(input, 'productSizeId'))
  const equivalents = readEquivalentSizes(input)
  if (!Number.isSafeInteger(productSizeId) || productSizeId <= 0) {
    throw new BusinessRuleError('Choose a valid size.')
  }

  const rows = await tx<
    { product_size_id: number; native_system: SizeSystem; category_name: string }[]
  >`
    select ps.product_size_id, s.size_system as native_system, c.category_name
    from public.product_sizes ps
    join public.sizes s on s.size_id = ps.size_id
    join public.products p on p.product_id = ps.product_id
    join public.categories c on c.category_id = p.category_id
    where ps.product_size_id = ${productSizeId}
    for update of ps
  `
  const size = rows[0]
  if (!size) throw new BusinessRuleError('That size was not found.')
  const allowedSystems = sizeSystemsForCategory(size.category_name)

  for (const system of allowedSystems) {
    if (system === size.native_system) continue
    const value = equivalents[system]
    if (value !== undefined && typeof value !== 'string') {
      throw new BusinessRuleError('Size chart equivalents must be text.')
    }
    if (typeof value !== 'string' || !value.trim()) {
      await tx`
        delete from public.product_size_equivalents
        where product_size_id = ${productSizeId} and size_system = ${system}
      `
      continue
    }

    const equivalent = await getOrCreateSizeOption(tx, system, value)
    await tx`
      insert into public.product_size_equivalents (product_size_id, size_system, size_id)
      values (${productSizeId}, ${system}, ${equivalent.id})
      on conflict (product_size_id, size_system)
      do update set size_id = excluded.size_id
    `
  }

  return { id: String(productSizeId) }
}

async function createVariant(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const productSizeId = Number(text(input, 'productSizeId'))
  const color = text(input, 'color')
  const price = nonnegativeNumber(input, 'price')
  const cost = nonnegativeNumber(input, 'cost')
  const reorderPoint = nonnegativeInteger(input, 'reorderPoint')
  const safetyStock = nonnegativeInteger(input, 'safetyStock')
  const openingStock = nonnegativeInteger(input, 'openingStock')
  const warehouseId = warehouseIdFor(input)

  if (!Number.isSafeInteger(productSizeId) || productSizeId <= 0) {
    throw new BusinessRuleError('Choose a valid size.')
  }
  const sizes = await tx<
    {
      product_id: number
      product_name: string
      size_name: string
      supplier_id: number | null
    }[]
  >`
    select ps.product_id, p.product_name, p.supplier_id, s.size_name
    from public.product_sizes ps
    join public.products p on p.product_id = ps.product_id
    join public.sizes s on s.size_id = ps.size_id
    where ps.product_size_id = ${productSizeId}
    for update of ps
  `
  const size = sizes[0]
  if (!size) throw new BusinessRuleError('That size was not found.')

  const colorOption = await getOrCreateColor(tx, color)
  const duplicate = await tx`
    select 1 from public.product_variants
    where product_size_id = ${productSizeId} and color_id = ${colorOption.id}
  `
  if (duplicate.length) {
    throw new BusinessRuleError(`A ${color} color already exists for size ${size.size_name}.`)
  }

  const rows = await tx<{ variant_id: number }[]>`
    insert into public.product_variants (
      product_id, product_size_id, color_id, sku, size, color, price, cost
    )
    values (
      ${size.product_id}, ${productSizeId}, ${colorOption.id}, ${`AUTO-${crypto.randomUUID()}`},
      ${size.size_name}, ${colorOption.name}, ${price}, ${cost}
    )
    returning variant_id
  `
  const variantId = rows[0].variant_id
  const productId = size.product_id
  const sizeLabel = size.size_name
  const sku = await generateVariantSku(tx, productId, variantId, sizeLabel, colorOption.name)
  const updated = await tx<{ variant_id: number }[]>`
    update public.product_variants set sku = ${sku}
    where variant_id = ${variantId}
    returning variant_id
  `
  if (!updated.length) throw new BusinessRuleError('Unable to generate a unique SKU.')

  await tx`
    update public.inventory
    set reorder_point = ${reorderPoint}, safety_stock = ${safetyStock}
    where variant_id = ${variantId} and warehouse_id = ${warehouseId}
  `

  if (openingStock > 0) {
    await tx`
      insert into public.inventory_transactions
        (variant_id, warehouse_id, user_id, transaction_type, quantity, remarks)
      values
        (${variantId}, ${warehouseId}, ${user!.id}::uuid, 'ADJUSTMENT', ${openingStock},
         ${remark('Opening stock for new variant', `OPENING-${sku}`)})
    `
  }
  if (size.supplier_id != null) {
    await tx`
      insert into public.supplier_products
        (supplier_id, variant_id, supplier_sku, unit_cost)
      values (${size.supplier_id}, ${variantId}, null, ${cost})
    `
  }
  return { id: String(variantId), openingStock, productId: String(productId), sku }
}

async function createProductVariants(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
  allowProcurement = false,
) {
  requireRole(
    user!.role as StaffRole,
    allowProcurement
      ? ['administrator', 'inventory', 'procurement', 'manager']
      : ['administrator', 'inventory', 'manager'],
  )
  const productId = Number(text(input, 'productId'))
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new BusinessRuleError('Choose a valid product.')
  }
  if (!Array.isArray(input.variants) || input.variants.length === 0 || input.variants.length > 20) {
    throw new BusinessRuleError('Add between 1 and 20 variants.')
  }

  const products = await tx<{ category_name: string }[]>`
    select c.category_name
    from public.products p
    join public.categories c on c.category_id = p.category_id
    where p.product_id = ${productId}
    for update of p
  `
  const product = products[0]
  if (!product) throw new BusinessRuleError('That product was not found.')
  const allowedSystems = sizeSystemsForCategory(product.category_name)
  const warehouseId = warehouseIdFor(input)
  const results: Array<Awaited<ReturnType<typeof createVariant>>> = []

  for (const value of input.variants) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new BusinessRuleError('A variant is invalid.')
    }
    const item = value as Input
    const sizeOptionId = Number(text(item, 'sizeOptionId'))
    if (!Number.isSafeInteger(sizeOptionId) || sizeOptionId <= 0) {
      throw new BusinessRuleError('Choose a valid size.')
    }
    const sizeOptions = await tx<{ size_id: number; size_system: SizeSystem }[]>`
      select size_id, size_system
      from public.sizes
      where size_id = ${sizeOptionId}
    `
    const sizeOption = sizeOptions[0]
    if (!sizeOption) throw new BusinessRuleError('That size option was not found.')
    if (!allowedSystems.includes(sizeOption.size_system)) {
      throw new BusinessRuleError('Choose a size that matches this product category.')
    }

    const groups = await tx<{ product_size_id: number }[]>`
      insert into public.product_sizes (product_id, size_id)
      values (${productId}, ${sizeOptionId})
      on conflict (product_id, size_id) do nothing
      returning product_size_id
    `
    const group =
      groups[0] ??
      (
        await tx<{ product_size_id: number }[]>`
          select product_size_id
          from public.product_sizes
          where product_id = ${productId} and size_id = ${sizeOptionId}
        `
      )[0]
    if (!group) throw new BusinessRuleError('Unable to create the product size.')

    results.push(
      await createVariant(
        {
          productSizeId: String(group.product_size_id),
          color: item.color,
          price: item.price,
          cost: item.cost,
          openingStock: item.openingStock,
          reorderPoint: item.reorderPoint,
          safetyStock: item.safetyStock,
          warehouseId: String(warehouseId),
        },
        user,
        tx,
      ),
    )
  }
  return { productId: String(productId), variants: results }
}

async function syncProductVariants(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const productId = Number(text(input, 'productId'))
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new BusinessRuleError('Choose a valid product.')
  }
  if (!Array.isArray(input.variants) || input.variants.length === 0 || input.variants.length > 200) {
    throw new BusinessRuleError('Add between 1 and 200 variants.')
  }
  const products = await tx<{ category_name: string }[]>`
    select c.category_name from public.products p
    join public.categories c on c.category_id = p.category_id
    where p.product_id = ${productId} for update of p
  `
  if (!products[0]) throw new BusinessRuleError('That product was not found.')
  const warehouseId = warehouseIdFor(input)
  const kept: number[] = []

  for (const value of input.variants) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new BusinessRuleError('A variant is invalid.')
    }
    const item = value as Input
    const sizeName = text(item, 'size')
    const sizeSystem = text(item, 'sizeSystem') as SizeSystem
    if (!isSizeSystem(sizeSystem)) throw new BusinessRuleError('Choose a valid size system.')
    const color = text(item, 'color')
    const price = nonnegativeNumber(item, 'price')
    const cost = nonnegativeNumber(item, 'cost')
    const reorderPoint = nonnegativeInteger(item, 'reorderPoint')
    const safetyStock = nonnegativeInteger(item, 'safetyStock')
    const openingStock = Object.hasOwn(item, 'openingStock')
      ? nonnegativeInteger(item, 'openingStock')
      : 0

    const sizeOption = await getOrCreateSizeOption(
      tx,
      sizeSystem,
      normalizeSizeLabel(sizeSystem, sizeName),
    )
    const groups = await tx<{ product_size_id: number }[]>`
      insert into public.product_sizes (product_id, size_id)
      values (${productId}, ${sizeOption.id})
      on conflict (product_id, size_id) do nothing
      returning product_size_id
    `
    const productSizeId =
      groups[0]?.product_size_id ??
      (
        await tx<{ product_size_id: number }[]>`
          select product_size_id from public.product_sizes
          where product_id = ${productId} and size_id = ${sizeOption.id}
        `
      )[0]?.product_size_id
    if (!productSizeId) throw new BusinessRuleError('Unable to create the product size.')
    const colorOption = await getOrCreateColor(tx, color)

    const existing = await tx<{ variant_id: number }[]>`
      select variant_id from public.product_variants
      where product_size_id = ${productSizeId} and color_id = ${colorOption.id}
      for update
    `
    if (existing[0]) {
      const variantId = existing[0].variant_id
      await tx`
        update public.product_variants
        set price = ${price}, cost = ${cost}, active = true
        where variant_id = ${variantId}
      `
      await tx`
        update public.inventory
        set reorder_point = ${reorderPoint}, safety_stock = ${safetyStock}
        where variant_id = ${variantId} and warehouse_id = ${warehouseId}
      `
      kept.push(variantId)
    } else {
      const created = await createVariant(
        {
          productSizeId: String(productSizeId),
          color,
          price,
          cost,
          openingStock,
          reorderPoint,
          safetyStock,
          warehouseId: String(warehouseId),
        },
        user,
        tx,
      )
      kept.push(Number(created.id))
    }
  }

  const allVariants = await tx<{ variant_id: number }[]>`
    select variant_id from public.product_variants where product_id = ${productId}
  `
  for (const variant of allVariants) {
    if (kept.includes(variant.variant_id)) continue
    const history = await tx`
      select 1 from public.inventory_transactions where variant_id = ${variant.variant_id} limit 1
    `
    const stock = await tx<{ qty: string | number }[]>`
      select coalesce(sum(quantity_on_hand), 0) as qty
      from public.inventory where variant_id = ${variant.variant_id}
    `
    if (history.length || Number(stock[0]?.qty ?? 0) > 0) {
      await tx`
        update public.product_variants set active = false where variant_id = ${variant.variant_id}
      `
    } else {
      await tx`delete from public.supplier_products where variant_id = ${variant.variant_id}`
      await tx`delete from public.inventory where variant_id = ${variant.variant_id}`
      await tx`delete from public.product_variants where variant_id = ${variant.variant_id}`
    }
  }
  return { productId: String(productId), variants: kept.length }
}

async function generateVariantSku(
  tx: Tx,
  productId: number,
  variantId: number,
  size: string,
  color: string,
) {
  const segment = (value: string, fallback: string) =>
    value
      .toUpperCase()
      .replaceAll(/[^A-Z0-9]+/g, '-')
      .replaceAll(/^-|-$/g, '')
      .slice(0, 20) || fallback
  const baseSku = `TL-${productId}-${variantId}-${segment(size, 'SIZE')}-${segment(color, 'COLOR')}`
  const collisions = await tx`
    select 1 from public.product_variants
    where sku = ${baseSku} and variant_id <> ${variantId}
  `
  return collisions.length ? `${baseSku}-${crypto.randomUUID().slice(0, 8).toUpperCase()}` : baseSku
}

async function updateVariant(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const variantId = Number(text(input, 'variantId'))
  const sizeOptionId = Number(text(input, 'sizeOptionId'))
  const color = text(input, 'color')
  const price = nonnegativeNumber(input, 'price')
  const cost = nonnegativeNumber(input, 'cost')
  const reorderPoint = nonnegativeInteger(input, 'reorderPoint')
  const safetyStock = nonnegativeInteger(input, 'safetyStock')

  if (!Number.isSafeInteger(variantId) || variantId <= 0) {
    throw new BusinessRuleError('Choose a valid variant.')
  }
  if (!Number.isSafeInteger(sizeOptionId) || sizeOptionId <= 0) {
    throw new BusinessRuleError('Choose a valid size.')
  }

  const variants = await tx<
    {
      variant_id: number
      product_id: number
      product_size_id: number
      size_id: number
      color_id: number
      sku: string
      category_name: string
    }[]
  >`
    select
      v.variant_id,
      v.product_id,
      v.product_size_id,
      ps.size_id,
      v.color_id,
      v.sku,
      c.category_name
    from public.product_variants v
    join public.product_sizes ps on ps.product_size_id = v.product_size_id
    join public.products p on p.product_id = v.product_id
    join public.categories c on c.category_id = p.category_id
    where v.variant_id = ${variantId}
    for update of v
  `
  const variant = variants[0]
  if (!variant) throw new BusinessRuleError('That variant was not found.')

  const sizeOptions = await tx<{ size_id: number; size_system: SizeSystem; size_name: string }[]>`
    select size_id, size_system, size_name
    from public.sizes
    where size_id = ${sizeOptionId}
  `
  const sizeOption = sizeOptions[0]
  if (!sizeOption) throw new BusinessRuleError('That size option was not found.')

  const colorOption = await getOrCreateColor(tx, color)
  const sizeChanged = sizeOptionId !== variant.size_id
  const colorChanged = colorOption.id !== variant.color_id
  const identityChanged = sizeChanged || colorChanged
  if (
    sizeChanged &&
    !sizeSystemsForCategory(variant.category_name).includes(sizeOption.size_system)
  ) {
    throw new BusinessRuleError('Choose a size that matches this product category.')
  }

  if (identityChanged) {
    const history = await tx<{ has_history: boolean }[]>`
      select
        exists (select 1 from public.sale_items where variant_id = ${variantId})
        or exists (select 1 from public.customer_order_items where variant_id = ${variantId})
        or exists (select 1 from public.purchase_order_items where variant_id = ${variantId})
        or exists (select 1 from public.inventory_transactions where variant_id = ${variantId})
        or coalesce((
          select quantity_on_hand from public.inventory where variant_id = ${variantId}
        ), 0) > 0 as has_history
    `
    if (history[0]?.has_history) {
      throw new BusinessRuleError(
        'Size and color can only change before this variant has stock or sales, order, purchase, or inventory history.',
      )
    }

    const duplicates = await tx`
      select 1
      from public.product_variants v
      join public.product_sizes ps on ps.product_size_id = v.product_size_id
      where ps.product_id = ${variant.product_id}
        and ps.size_id = ${sizeOptionId}
        and v.color_id = ${colorOption.id}
        and v.variant_id <> ${variantId}
    `
    if (duplicates.length) {
      throw new BusinessRuleError(
        `A ${colorOption.name} color already exists for size ${sizeOption.size_name}.`,
      )
    }
  }

  let productSizeId = variant.product_size_id
  if (sizeChanged) {
    const groups = await tx<{ product_size_id: number }[]>`
      insert into public.product_sizes (product_id, size_id)
      values (${variant.product_id}, ${sizeOptionId})
      on conflict (product_id, size_id) do nothing
      returning product_size_id
    `
    const group =
      groups[0] ??
      (
        await tx<{ product_size_id: number }[]>`
          select product_size_id
          from public.product_sizes
          where product_id = ${variant.product_id} and size_id = ${sizeOptionId}
        `
      )[0]
    if (!group) throw new BusinessRuleError('Unable to create the product size.')
    productSizeId = group.product_size_id
  }

  const sku = identityChanged
    ? await generateVariantSku(
        tx,
        variant.product_id,
        variantId,
        sizeOption.size_name,
        colorOption.name,
      )
    : variant.sku
  const updated = identityChanged
    ? await tx<{ variant_id: number; sku: string }[]>`
        update public.product_variants
        set
          product_size_id = ${productSizeId},
          color_id = ${colorOption.id},
          size = ${sizeOption.size_name},
          color = ${colorOption.name},
          sku = ${sku},
          price = ${price},
          cost = ${cost}
        where variant_id = ${variantId}
        returning variant_id, sku
      `
    : await tx<{ variant_id: number; sku: string }[]>`
        update public.product_variants
        set price = ${price}, cost = ${cost}
        where variant_id = ${variantId}
        returning variant_id, sku
      `
  if (!updated.length) throw new BusinessRuleError('That variant was not found.')

  const warehouseId = warehouseIdFor(input)
  await tx`
    insert into public.inventory
      (variant_id, warehouse_id, quantity_on_hand, reorder_point, safety_stock)
    values (${variantId}, ${warehouseId}, 0, ${reorderPoint}, ${safetyStock})
    on conflict (variant_id, warehouse_id) do update
    set reorder_point = excluded.reorder_point, safety_stock = excluded.safety_stock
  `

  return {
    id: String(variantId),
    sku: updated[0].sku,
    size: sizeOption.size_name,
    color: colorOption.name,
  }
}

async function setVariantActive(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const variantId = Number(text(input, 'variantId'))
  const isActive = input.isActive

  if (!Number.isSafeInteger(variantId) || variantId <= 0) {
    throw new BusinessRuleError('Choose a valid variant.')
  }
  if (typeof isActive !== 'boolean') {
    throw new BusinessRuleError('Choose whether the variant is active.')
  }

  const rows = await tx<{ variant_id: number; sku: string }[]>`
    update public.product_variants
    set active = ${isActive}
    where variant_id = ${variantId}
    returning variant_id, sku
  `
  if (!rows.length) throw new BusinessRuleError('That variant was not found.')
  return { id: String(rows[0].variant_id), isActive, sku: rows[0].sku }
}

async function deleteProduct(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'manager'])
  const productId = Number(text(input, 'productId'))
  if (!Number.isInteger(productId)) throw new BusinessRuleError('Choose a valid product.')

  const products = await tx<{ product_name: string }[]>`
    select product_name from public.products where product_id = ${productId}
  `
  const product = products[0]
  if (!product) throw new BusinessRuleError('That product was not found.')

  const variants = await tx`
    select 1 from public.product_variants where product_id = ${productId}
  `
  if (variants.length) {
    throw new BusinessRuleError(
      'This product still has variants. Remove its variants first to preserve inventory history.',
    )
  }
  await tx`
    delete from public.products where product_id = ${productId}
  `
  return { id: String(productId), name: product.product_name }
}

const OPERATIONS_ADMIN_ROLES: StaffRole[] = ['administrator', 'manager']
const WAREHOUSE_OPERATOR_ROLES: StaffRole[] = ['administrator', 'inventory', 'manager']
const PRODUCTION_ROLES: StaffRole[] = ['administrator', 'production', 'inventory', 'manager']
const INTEGRATION_PROVIDERS = ['tiktok-shop', 'payment', 'courier'] as const

function booleanField(input: Input, field: string) {
  const value = input[field]
  if (typeof value !== 'boolean') throw new BusinessRuleError(`${field} must be true or false.`)
  return value
}

async function createWarehouse(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const code = text(input, 'warehouseCode').toUpperCase()
  const name = text(input, 'warehouseName')
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) {
    throw new BusinessRuleError('Use 2 to 20 letters, numbers, dashes, or underscores for the code.')
  }
  if (name.length > 100) throw new BusinessRuleError('Warehouse name must be 100 characters or fewer.')
  const duplicate = await tx`
    select 1 from public.warehouses
    where warehouse_code = ${code} or lower(warehouse_name) = ${name.toLowerCase()}
  `
  if (duplicate.length) throw new BusinessRuleError('That warehouse code or name is already in use.')
  const rows = await tx<{ warehouse_id: number; warehouse_code: string }[]>`
    insert into public.warehouses
      (warehouse_code, warehouse_name, address, contact_person, contact_phone, is_default)
    values (
      ${code}, ${name}, ${optionalText(input, 'address') ?? null},
      ${optionalText(input, 'contactPerson') ?? null},
      ${optionalText(input, 'contactPhone') ?? null},
      false
    )
    returning warehouse_id, warehouse_code
  `
  return { id: String(rows[0].warehouse_id), code: rows[0].warehouse_code, name }
}

async function setWarehouseDefault(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const warehouseId = positiveId(input.warehouseId, 'warehouse')
  const rows = await tx<{ active: boolean }[]>`
    select active from public.warehouses where warehouse_id = ${warehouseId} for update
  `
  if (!rows[0]) throw new BusinessRuleError('That warehouse was not found.')
  if (!rows[0].active) throw new BusinessRuleError('Only an active warehouse can be the default.')
  await tx`update public.warehouses set is_default = false, updated_at = now() where is_default`
  await tx`
    update public.warehouses
    set is_default = true, updated_at = now()
    where warehouse_id = ${warehouseId}
  `
  return { id: String(warehouseId), isDefault: true }
}

async function setWarehouseActive(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const warehouseId = positiveId(input.warehouseId, 'warehouse')
  const active = booleanField(input, 'active')
  const rows = await tx<{ is_default: boolean }[]>`
    select is_default from public.warehouses
    where warehouse_id = ${warehouseId} for update
  `
  if (!rows[0]) throw new BusinessRuleError('That warehouse was not found.')
  if (!active && rows[0].is_default) {
    throw new BusinessRuleError('Choose another default warehouse before deactivating this one.')
  }
  await tx`
    update public.warehouses set active = ${active}, updated_at = now()
    where warehouse_id = ${warehouseId}
  `
  return { id: String(warehouseId), active }
}

async function updateWarehouse(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const warehouseId = positiveId(input.warehouseId, 'warehouse')
  const name = text(input, 'warehouseName')
  if (name.length > 100) throw new BusinessRuleError('Warehouse name must be 100 characters or fewer.')
  const existing = await tx`
    select warehouse_id from public.warehouses where warehouse_id = ${warehouseId} for update
  `
  if (!existing.length) throw new BusinessRuleError('That warehouse was not found.')
  const duplicate = await tx`
    select 1 from public.warehouses
    where warehouse_id <> ${warehouseId} and lower(warehouse_name) = ${name.toLowerCase()}
  `
  if (duplicate.length) throw new BusinessRuleError('That warehouse name is already in use.')
  await tx`
    update public.warehouses
    set warehouse_name = ${name},
        address = ${optionalText(input, 'address') ?? null},
        contact_person = ${optionalText(input, 'contactPerson') ?? null},
        contact_phone = ${optionalText(input, 'contactPhone') ?? null},
        updated_at = now()
    where warehouse_id = ${warehouseId}
  `
  return { id: String(warehouseId), name }
}

async function deleteWarehouse(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const warehouseId = positiveId(input.warehouseId, 'warehouse')
  const rows = await tx<{ is_default: boolean }[]>`
    select is_default from public.warehouses where warehouse_id = ${warehouseId} for update
  `
  if (!rows[0]) throw new BusinessRuleError('That warehouse was not found.')
  if (rows[0].is_default) {
    throw new BusinessRuleError('Choose another default warehouse before deleting this one.')
  }
  const stock = await tx`
    select 1 from public.inventory where warehouse_id = ${warehouseId} limit 1
  `
  if (stock.length) {
    throw new BusinessRuleError('This warehouse still has stock. Transfer or adjust it to zero first.')
  }
  const transfers = await tx`
    select 1 from public.warehouse_transfers
    where source_warehouse_id = ${warehouseId} or destination_warehouse_id = ${warehouseId}
    limit 1
  `
  if (transfers.length) {
    throw new BusinessRuleError('This warehouse is used by stock transfers and cannot be deleted.')
  }
  // shortcut: historical orders/sales may still reference this warehouse at the DB
  // level; if so the delete fails with a generic error rather than a friendly one.
  await tx`delete from public.warehouses where warehouse_id = ${warehouseId}`
  return { id: String(warehouseId), deleted: true }
}

async function createCourier(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const name = text(input, 'courierName')
  const code = text(input, 'courierCode').toUpperCase()
  const prefix = text(input, 'trackingPrefix').toUpperCase()
  if (name.length > 80) throw new BusinessRuleError('Courier name must be 80 characters or fewer.')
  if (!/^[A-Z0-9]{2,10}$/.test(code) || !/^[A-Z0-9]{2,10}$/.test(prefix)) {
    throw new BusinessRuleError('Use 2-10 letters or numbers for the code and tracking prefix.')
  }
  const duplicate = await tx`
    select 1 from public.couriers where lower(courier_code) = ${code.toLowerCase()}
  `
  if (duplicate.length) throw new BusinessRuleError('That courier code is already in use.')
  const rows = await tx<{ courier_id: number }[]>`
    insert into public.couriers (courier_name, courier_code, tracking_prefix, contact)
    values (${name}, ${code}, ${prefix}, ${optionalText(input, 'contact') ?? null})
    returning courier_id
  `
  const courierId = rows[0].courier_id
  await tx`
    update public.couriers set is_default = true
    where courier_id = ${courierId}
      and not exists (select 1 from public.couriers where is_default and courier_id <> ${courierId})
  `
  return { id: String(courierId), name, code }
}

async function updateCourier(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const courierId = positiveId(input.courierId, 'courier')
  const name = text(input, 'courierName')
  const prefix = text(input, 'trackingPrefix').toUpperCase()
  if (name.length > 80) throw new BusinessRuleError('Courier name must be 80 characters or fewer.')
  if (!/^[A-Z0-9]{2,10}$/.test(prefix)) {
    throw new BusinessRuleError('Use 2-10 letters or numbers for the tracking prefix.')
  }
  const existing = await tx`
    select courier_id from public.couriers where courier_id = ${courierId} for update
  `
  if (!existing.length) throw new BusinessRuleError('That courier was not found.')
  await tx`
    update public.couriers
    set courier_name = ${name},
        tracking_prefix = ${prefix},
        contact = ${optionalText(input, 'contact') ?? null},
        updated_at = now()
    where courier_id = ${courierId}
  `
  return { id: String(courierId), name }
}

async function setCourierDefault(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const courierId = positiveId(input.courierId, 'courier')
  const rows = await tx<{ active: boolean }[]>`
    select active from public.couriers where courier_id = ${courierId} for update
  `
  if (!rows[0]) throw new BusinessRuleError('That courier was not found.')
  if (!rows[0].active) throw new BusinessRuleError('Only an active courier can be the default.')
  await tx`update public.couriers set is_default = false, updated_at = now() where is_default`
  await tx`
    update public.couriers set is_default = true, updated_at = now() where courier_id = ${courierId}
  `
  return { id: String(courierId), isDefault: true }
}

async function setCourierActive(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const courierId = positiveId(input.courierId, 'courier')
  const active = booleanField(input, 'active')
  const rows = await tx<{ is_default: boolean }[]>`
    select is_default from public.couriers where courier_id = ${courierId} for update
  `
  if (!rows[0]) throw new BusinessRuleError('That courier was not found.')
  if (!active && rows[0].is_default) {
    throw new BusinessRuleError('Choose another default courier before deactivating this one.')
  }
  await tx`
    update public.couriers set active = ${active}, updated_at = now() where courier_id = ${courierId}
  `
  return { id: String(courierId), active }
}

async function deleteCourier(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const courierId = positiveId(input.courierId, 'courier')
  const rows = await tx<{ is_default: boolean }[]>`
    select is_default from public.couriers where courier_id = ${courierId} for update
  `
  if (!rows[0]) throw new BusinessRuleError('That courier was not found.')
  if (rows[0].is_default) {
    throw new BusinessRuleError('Choose another default courier before deleting this one.')
  }
  await tx`delete from public.couriers where courier_id = ${courierId}`
  return { id: String(courierId), deleted: true }
}

async function createTransfer(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, WAREHOUSE_OPERATOR_ROLES)
  const sourceId = positiveId(input.sourceWarehouseId, 'source warehouse')
  const destinationId = positiveId(input.destinationWarehouseId, 'destination warehouse')
  if (sourceId === destinationId) {
    throw new BusinessRuleError('Choose two different warehouses for a transfer.')
  }
  const warehouses = await tx<{ warehouse_id: number; active: boolean }[]>`
    select warehouse_id, active from public.warehouses
    where warehouse_id in (${sourceId}, ${destinationId})
    for update
  `
  if (warehouses.length !== 2 || warehouses.some((row) => !row.active)) {
    throw new BusinessRuleError('Choose two active warehouses for a transfer.')
  }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    throw new BusinessRuleError('Add between 1 and 50 variants to transfer.')
  }
  const quantities = new Map<number, number>()
  for (const raw of input.items) {
    if (!raw || typeof raw !== 'object') throw new BusinessRuleError('A transfer item is invalid.')
    const item = raw as Input
    const variantId = positiveId(item.variantId, 'variant')
    const quantity = integer(item, 'quantity')
    if (quantity <= 0) throw new BusinessRuleError('Transfer quantities must be positive.')
    if (quantities.has(variantId)) {
      throw new BusinessRuleError('Each variant can appear only once in a transfer.')
    }
    quantities.set(variantId, quantity)
  }
  for (const [variantId, quantity] of quantities) {
    const variant = await loadVariant(tx, String(variantId), sourceId)
    const current = await lockStock(tx, variant.variant_id, sourceId)
    applySale(current, quantity)
  }
  const rows = await tx<{ transfer_id: number; transfer_number: string }[]>`
    insert into public.warehouse_transfers
      (source_warehouse_id, destination_warehouse_id, notes, created_by)
    values (${sourceId}, ${destinationId}, ${optionalText(input, 'notes') ?? null}, ${user!.id}::uuid)
    returning transfer_id, transfer_number
  `
  for (const [variantId, quantity] of quantities) {
    await tx`
      insert into public.warehouse_transfer_items (transfer_id, variant_id, quantity)
      values (${rows[0].transfer_id}, ${variantId}, ${quantity})
    `
  }
  return { id: String(rows[0].transfer_id), number: rows[0].transfer_number, status: 'pending' }
}

async function lockTransfer(tx: Tx, transferId: number) {
  const rows = await tx<
    {
      transfer_id: number
      transfer_number: string
      source_warehouse_id: number
      destination_warehouse_id: number
      status: string
    }[]
  >`
    select transfer_id, transfer_number, source_warehouse_id, destination_warehouse_id, status
    from public.warehouse_transfers
    where transfer_id = ${transferId}
    for update
  `
  const transfer = rows[0]
  if (!transfer) throw new BusinessRuleError('That stock transfer was not found.')
  const items = await tx<{ variant_id: number; quantity: number }[]>`
    select variant_id, quantity from public.warehouse_transfer_items
    where transfer_id = ${transferId}
    order by variant_id
  `
  if (!items.length) throw new BusinessRuleError('This transfer has no item lines.')
  return { transfer, items }
}

async function shipTransfer(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, WAREHOUSE_OPERATOR_ROLES)
  const transferId = positiveId(input.transferId, 'transfer')
  const { transfer, items } = await lockTransfer(tx, transferId)
  if (transfer.status !== 'pending') {
    throw new BusinessRuleError('Only a pending transfer can be shipped.')
  }
  for (const item of items) {
    const current = await lockStock(tx, item.variant_id, transfer.source_warehouse_id)
    applySale(current, item.quantity)
    await saveStock(
      tx,
      item.variant_id,
      transfer.source_warehouse_id,
      'TRANSFER_OUT',
      -item.quantity,
      remark('Stock transfer shipped', transfer.transfer_number),
      user!.id,
    )
  }
  await tx`
    update public.warehouse_transfers
    set status = 'in_transit', tracking_status = 'out_for_transfer',
      shipped_by = ${user!.id}::uuid, shipped_at = now(), updated_at = now()
    where transfer_id = ${transferId}
  `
  return { id: String(transferId), number: transfer.transfer_number, status: 'in_transit' }
}

async function receiveTransfer(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, WAREHOUSE_OPERATOR_ROLES)
  const transferId = positiveId(input.transferId, 'transfer')
  const { transfer, items } = await lockTransfer(tx, transferId)
  if (transfer.status !== 'in_transit') {
    throw new BusinessRuleError('Only an in-transit transfer can be received.')
  }
  for (const item of items) {
    await lockStock(tx, item.variant_id, transfer.destination_warehouse_id)
    await saveStock(
      tx,
      item.variant_id,
      transfer.destination_warehouse_id,
      'TRANSFER_IN',
      item.quantity,
      remark('Stock transfer received', transfer.transfer_number),
      user!.id,
    )
  }
  await tx`
    update public.warehouse_transfers
    set status = 'received', tracking_status = 'delivered',
      received_by = ${user!.id}::uuid, received_at = now(), updated_at = now()
    where transfer_id = ${transferId}
  `
  return { id: String(transferId), number: transfer.transfer_number, status: 'received' }
}

async function cancelTransfer(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, WAREHOUSE_OPERATOR_ROLES)
  const transferId = positiveId(input.transferId, 'transfer')
  const { transfer } = await lockTransfer(tx, transferId)
  if (transfer.status !== 'pending') {
    throw new BusinessRuleError('Only a pending transfer can be cancelled.')
  }
  await tx`
    update public.warehouse_transfers
    set status = 'cancelled', updated_at = now()
    where transfer_id = ${transferId}
  `
  return { id: String(transferId), number: transfer.transfer_number, status: 'cancelled' }
}

async function advanceTransfer(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, WAREHOUSE_OPERATOR_ROLES)
  const transferId = positiveId(input.transferId, 'transfer')
  const next = text(input, 'nextStatus')
  if (!['near_warehouse', 'offloading'].includes(next)) {
    throw new BusinessRuleError('Choose a valid transfer tracking status.')
  }
  const { transfer } = await lockTransfer(tx, transferId)
  if (transfer.status !== 'in_transit') {
    throw new BusinessRuleError('Only an in-transit transfer can be updated.')
  }
  await tx`
    update public.warehouse_transfers set tracking_status = ${next}, updated_at = now()
    where transfer_id = ${transferId}
  `
  return { id: String(transferId), trackingStatus: next }
}

async function createMaterial(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, WAREHOUSE_OPERATOR_ROLES)
  const code = text(input, 'materialCode').toUpperCase()
  const name = text(input, 'materialName')
  const type = text(input, 'materialType')
  if (!['Fabric', 'Trim', 'Packaging'].includes(type)) {
    throw new BusinessRuleError('Choose Fabric, Trim, or Packaging.')
  }
  const unit = optionalText(input, 'unit') ?? 'meters'
  const onHand = nonnegativeInteger(input, 'quantityOnHand')
  const reorderPoint = nonnegativeInteger(input, 'reorderPoint')
  const safetyStock = nonnegativeInteger(input, 'safetyStock')
  const duplicate = await tx`select 1 from public.materials where material_code = ${code}`
  if (duplicate.length) throw new BusinessRuleError('That material code is already in use.')
  const rows = await tx<{ material_id: number }[]>`
    insert into public.materials
      (material_code, material_name, material_type, unit, quantity_on_hand, reorder_point, safety_stock)
    values (${code}, ${name}, ${type}, ${unit}, ${onHand}, ${reorderPoint}, ${safetyStock})
    returning material_id
  `
  if (onHand > 0) {
    await tx`
      insert into public.material_transactions
        (material_id, transaction_type, quantity, remarks, user_id)
      values (${rows[0].material_id}, 'ADJUSTMENT', ${onHand}, 'Opening material stock', ${user!.id}::uuid)
    `
  }
  return { id: String(rows[0].material_id), code, name }
}

async function receiveMaterial(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, PRODUCTION_ROLES)
  const materialId = positiveId(input.materialId, 'material')
  const quantity = integer(input, 'quantity')
  if (quantity <= 0) throw new BusinessRuleError('Receipt quantity must be positive.')
  const reference = optionalText(input, 'reference') ?? 'Material receipt'
  const rows = await tx<{ quantity_on_hand: number }[]>`
    update public.materials
    set quantity_on_hand = quantity_on_hand + ${quantity}, updated_at = now()
    where material_id = ${materialId} and active
    returning quantity_on_hand
  `
  if (!rows[0]) throw new BusinessRuleError('That material was not found.')
  await tx`
    insert into public.material_transactions
      (material_id, transaction_type, quantity, remarks, user_id)
    values (${materialId}, 'RECEIPT', ${quantity}, ${reference}, ${user!.id}::uuid)
  `
  return { id: String(materialId), onHand: rows[0].quantity_on_hand }
}

async function adjustMaterial(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, WAREHOUSE_OPERATOR_ROLES)
  const materialId = positiveId(input.materialId, 'material')
  const change = integer(input, 'change')
  const reason = text(input, 'reason')
  if (change === 0) throw new BusinessRuleError('Adjustment must be non-zero.')
  const rows = await tx<{ quantity_on_hand: number }[]>`
    update public.materials
    set quantity_on_hand = quantity_on_hand + ${change}, updated_at = now()
    where material_id = ${materialId} and quantity_on_hand + ${change} >= 0
    returning quantity_on_hand
  `
  if (!rows[0]) throw new BusinessRuleError('Adjustment would make material stock negative.')
  await tx`
    insert into public.material_transactions
      (material_id, transaction_type, quantity, remarks, user_id)
    values (${materialId}, 'ADJUSTMENT', ${change}, ${reason}, ${user!.id}::uuid)
  `
  return { id: String(materialId), onHand: rows[0].quantity_on_hand }
}

async function createWorkOrder(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, PRODUCTION_ROLES)
  const variantId = positiveId(input.variantId, 'variant')
  const quantity = integer(input, 'quantity')
  if (quantity <= 0) throw new BusinessRuleError('Production quantity must be positive.')
  const warehouseId = positiveId(input.warehouseId ?? DEFAULT_WAREHOUSE_ID, 'warehouse')
  const warehouses = await tx<{ active: boolean }[]>`
    select active from public.warehouses where warehouse_id = ${warehouseId}
  `
  if (!warehouses[0]?.active) throw new BusinessRuleError('Choose an active warehouse.')
  const variants = await tx<{ variant_id: number; product_id: number }[]>`
    select variant_id, product_id from public.product_variants where variant_id = ${variantId}
  `
  if (!variants[0]) throw new BusinessRuleError('That finished variant was not found.')
  const dueDate = optionalText(input, 'dueDate') ?? null
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    throw new BusinessRuleError('Due date must use YYYY-MM-DD.')
  }
  const materials = new Map<number, number>()
  if (input.materials !== undefined) {
    if (!Array.isArray(input.materials) || input.materials.length > 50) {
      throw new BusinessRuleError('Material requirements must be a list of up to 50 lines.')
    }
    for (const raw of input.materials) {
      if (!raw || typeof raw !== 'object') throw new BusinessRuleError('A material line is invalid.')
      const item = raw as Input
      const materialId = positiveId(item.materialId, 'material')
      const required = integer(item, 'quantityRequired')
      if (required <= 0) throw new BusinessRuleError('Required quantities must be positive.')
      if (materials.has(materialId)) {
        throw new BusinessRuleError('Each material can appear only once on a work order.')
      }
      materials.set(materialId, required)
    }
    if (materials.size) {
      const found = await tx<{ material_id: number }[]>`
        select material_id from public.materials where material_id = any(${[...materials.keys()]})
      `
      if (found.length !== materials.size) {
        throw new BusinessRuleError('One or more materials were not found.')
      }
    }
  }
  const rows = await tx<{ work_order_id: number; work_order_number: string }[]>`
    insert into public.work_orders
      (product_id, variant_id, warehouse_id, quantity, status, due_date, notes, created_by)
    values (
      ${variants[0].product_id}, ${variantId}, ${warehouseId}, ${quantity}, 'draft',
      ${dueDate}, ${optionalText(input, 'notes') ?? null}, ${user!.id}::uuid
    )
    returning work_order_id, work_order_number
  `
  for (const [materialId, required] of materials) {
    await tx`
      insert into public.work_order_materials (work_order_id, material_id, quantity_required)
      values (${rows[0].work_order_id}, ${materialId}, ${required})
    `
  }
  return { id: String(rows[0].work_order_id), number: rows[0].work_order_number, status: 'draft' }
}

async function transitionWorkOrder(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, PRODUCTION_ROLES)
  const workOrderId = positiveId(input.workOrderId, 'work order')
  const action = text(input, 'workOrderAction')
  if (!['release', 'start', 'complete', 'cancel'].includes(action)) {
    throw new BusinessRuleError('Choose a valid work-order action.')
  }
  const rows = await tx<
    {
      work_order_id: number
      work_order_number: string
      variant_id: number | null
      warehouse_id: number
      quantity: number
      status: string
    }[]
  >`
    select work_order_id, work_order_number, variant_id, warehouse_id, quantity, status
    from public.work_orders
    where work_order_id = ${workOrderId}
    for update
  `
  const order = rows[0]
  if (!order) throw new BusinessRuleError('That work order was not found.')
  const allowedFrom: Record<string, string[]> = {
    release: ['draft'],
    start: ['released'],
    complete: ['in_progress'],
    cancel: ['draft', 'released'],
  }
  if (!allowedFrom[action].includes(order.status)) {
    throw new BusinessRuleError(`A ${order.status} work order cannot be ${action}ed.`)
  }
  if (action === 'start') {
    const requirements = await tx<
      {
        work_order_material_id: number
        material_id: number
        quantity_required: number
        quantity_consumed: number
        quantity_on_hand: number
        material_name: string
      }[]
    >`
      select wm.work_order_material_id, wm.material_id, wm.quantity_required,
        wm.quantity_consumed, m.quantity_on_hand, m.material_name
      from public.work_order_materials wm
      join public.materials m on m.material_id = wm.material_id
      where wm.work_order_id = ${workOrderId}
      order by wm.material_id
      for update of wm, m
    `
    for (const line of requirements) {
      const needed = line.quantity_required - line.quantity_consumed
      if (needed > 0 && line.quantity_on_hand < needed) {
        throw new BusinessRuleError(`Not enough ${line.material_name} to start this work order.`)
      }
    }
    for (const line of requirements) {
      const needed = line.quantity_required - line.quantity_consumed
      if (needed <= 0) continue
      await tx`
        update public.materials
        set quantity_on_hand = quantity_on_hand - ${needed}, updated_at = now()
        where material_id = ${line.material_id}
      `
      await tx`
        update public.work_order_materials
        set quantity_consumed = quantity_consumed + ${needed}
        where work_order_material_id = ${line.work_order_material_id}
      `
      await tx`
        insert into public.material_transactions
          (material_id, transaction_type, quantity, remarks, user_id)
        values (
          ${line.material_id}, 'CONSUMPTION', ${needed},
          ${`Consumed by work order ${order.work_order_number}`}, ${user!.id}::uuid
        )
      `
    }
    await tx`
      update public.work_orders
      set status = 'in_progress', started_by = ${user!.id}::uuid, started_at = now(), updated_at = now()
      where work_order_id = ${workOrderId}
    `
    return { id: String(workOrderId), number: order.work_order_number, status: 'in_progress' }
  }
  if (action === 'complete') {
    if (order.variant_id == null) {
      throw new BusinessRuleError('Assign a finished variant before completing this work order.')
    }
    await lockStock(tx, order.variant_id, order.warehouse_id)
    await saveStock(
      tx,
      order.variant_id,
      order.warehouse_id,
      'PRODUCTION',
      order.quantity,
      remark('Finished goods completed', order.work_order_number),
      user!.id,
    )
    await tx`
      update public.work_orders
      set status = 'completed', completed_by = ${user!.id}::uuid, completed_at = now(), updated_at = now()
      where work_order_id = ${workOrderId}
    `
    return { id: String(workOrderId), number: order.work_order_number, status: 'completed' }
  }
  const nextStatus = action === 'release' ? 'released' : action === 'cancel' ? 'cancelled' : 'draft'
  await tx`
    update public.work_orders set status = ${nextStatus}, updated_at = now()
    where work_order_id = ${workOrderId}
  `
  return { id: String(workOrderId), number: order.work_order_number, status: nextStatus }
}

async function setIntegrationConnection(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const provider = text(input, 'provider')
  if (!integrationProviders.includes(provider as IntegrationProvider)) {
    throw new BusinessRuleError('Choose a supported integration provider.')
  }
  const connected = booleanField(input, 'connected')
  const mode = optionalText(input, 'mode') ?? 'simulated'
  if (!['simulated', 'live'].includes(mode)) {
    throw new BusinessRuleError('Integration mode must be simulated or live.')
  }
  if (mode === 'live') {
    const readiness = getIntegrationReadiness(provider as IntegrationProvider)
    throw new BusinessRuleError(readiness.blocker)
  }
  const rows = await tx`
    update public.integration_connections
    set status = ${connected ? 'connected' : 'disconnected'},
      mode = ${mode},
      connected_by = ${connected ? user!.id : null}::uuid,
      updated_at = now()
    where provider = ${provider}
    returning connection_id, provider, display_name, status, mode, last_sync_at
  `
  if (!rows[0]) throw new BusinessRuleError('That integration provider is not configured.')
  return {
    id: String(rows[0].connection_id),
    provider: rows[0].provider,
    status: rows[0].status,
    mode: rows[0].mode,
  }
}

async function createPlan(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['manager', 'administrator', 'procurement'])
  const name = text(input, 'planName')
  if (name.length > 120) throw new BusinessRuleError('Plan name must be 120 characters or fewer.')
  const rawItems = Array.isArray(input.items) ? input.items : []
  if (rawItems.length > 200) throw new BusinessRuleError('Add 200 or fewer items to a plan.')
  const planRows = await tx<{ plan_id: number }[]>`
    insert into public.plans (plan_name, period_start, period_end, notes, created_by)
    values (
      ${name}, ${optionalText(input, 'periodStart') ?? null},
      ${optionalText(input, 'periodEnd') ?? null}, ${optionalText(input, 'notes') ?? null},
      ${user!.id}::uuid
    )
    returning plan_id
  `
  const planId = planRows[0].plan_id
  let count = 0
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Input
    const variantId = positiveId(item.variantId, 'variant')
    const plannedQuantity = nonnegativeInteger(item, 'plannedQuantity')
    await tx`
      insert into public.plan_items (plan_id, variant_id, planned_quantity, reason)
      values (${planId}, ${variantId}, ${plannedQuantity}, ${optionalText(item, 'reason') ?? null})
    `
    count += 1
  }
  return { id: String(planId), name, itemCount: count }
}

async function deletePlan(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['manager', 'administrator', 'procurement'])
  const planId = positiveId(input.planId, 'plan')
  const rows = await tx`
    delete from public.plans where plan_id = ${planId} returning plan_id
  `
  if (!rows.length) throw new BusinessRuleError('That plan was not found.')
  return { id: String(planId), deleted: true }
}

async function createIntegrationConnection(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const provider = text(input, 'provider')
  if (!integrationProviders.includes(provider as IntegrationProvider)) {
    throw new BusinessRuleError('Choose a supported integration provider.')
  }
  const displayName = text(input, 'displayName')
  const scopes = Array.isArray(input.scopes)
    ? input.scopes.filter((value): value is string => typeof value === 'string' && value.trim() !== '')
    : []
  const existing = await tx`
    select 1 from public.integration_connections where provider = ${provider}
  `
  if (existing.length) throw new BusinessRuleError('That provider already has a connection.')
  const rows = await tx<{ connection_id: number }[]>`
    insert into public.integration_connections (provider, display_name, external_account_id, scopes)
    values (
      ${provider}, ${displayName}, ${optionalText(input, 'externalAccountId') ?? null}, ${scopes}
    )
    returning connection_id
  `
  return { id: String(rows[0].connection_id), provider }
}

async function updateIntegrationConnection(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const connectionId = positiveId(input.connectionId, 'connection')
  const displayName = text(input, 'displayName')
  const scopes = Array.isArray(input.scopes)
    ? input.scopes.filter((value): value is string => typeof value === 'string' && value.trim() !== '')
    : []
  const rows = await tx`
    update public.integration_connections
    set display_name = ${displayName},
        external_account_id = ${optionalText(input, 'externalAccountId') ?? null},
        scopes = ${scopes},
        updated_at = now()
    where connection_id = ${connectionId}
    returning connection_id
  `
  if (!rows[0]) throw new BusinessRuleError('That connection was not found.')
  return { id: String(connectionId), displayName }
}

async function testIntegrationConnection(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const provider = text(input, 'provider')
  if (!integrationProviders.includes(provider as IntegrationProvider)) {
    throw new BusinessRuleError('Choose a supported integration provider.')
  }
  const rows = await tx<{ status: string; mode: string }[]>`
    select status, mode from public.integration_connections where provider = ${provider}
  `
  const readiness = getIntegrationReadiness(provider as IntegrationProvider)
  return {
    provider,
    status: rows[0]?.status ?? 'disconnected',
    mode: rows[0]?.mode ?? 'simulated',
    liveAvailable: readiness.liveAvailable,
    message: readiness.liveAvailable
      ? 'Live provider adapter is available.'
      : `Simulated mode only. ${readiness.blocker}`,
  }
}

async function retryWebhookEvent(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const eventId = positiveId(input.eventId, 'webhook event')
  const rows = await tx<{ status: string }[]>`
    update public.integration_webhook_events
    set status = 'pending', next_attempt_at = now(), error = null
    where event_id = ${eventId} and status <> 'processed'
    returning status
  `
  if (!rows.length) throw new BusinessRuleError('Only an unprocessed event can be retried.')
  return { id: String(eventId), status: 'pending' }
}

async function simulateWebhookEvent(
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const providers = ['tiktok-shop', 'payment', 'courier'] as const
  const provider = providers[Math.floor(Math.random() * providers.length)]
  const eventType =
    provider === 'payment'
      ? 'payment.paid'
      : provider === 'courier'
        ? 'shipment.in_transit'
        : 'order.created'
  const externalEventId = `SIM-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const payload = JSON.stringify({ simulated: true, provider, eventType, at: new Date().toISOString() })
  const rows = await tx<{ event_id: number }[]>`
    insert into public.integration_webhook_events
      (provider, external_event_id, event_type, payload, signature_valid, status)
    values (${provider}, ${externalEventId}, ${eventType}, ${payload}::jsonb, true, 'received')
    returning event_id
  `
  return { id: String(rows[0].event_id), provider, eventType }
}

async function upsertChannelMapping(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const provider = optionalText(input, 'provider') ?? 'tiktok-shop'
  if (!integrationProviders.includes(provider as IntegrationProvider)) {
    throw new BusinessRuleError('Choose a supported channel provider.')
  }
  const variantId = positiveId(input.variantId, 'variant')
  const externalProductId = text(input, 'externalProductId')
  const externalSku = text(input, 'externalSku')
  if (externalProductId.length > 160 || externalSku.length > 160) {
    throw new BusinessRuleError('External product and SKU values must be 160 characters or fewer.')
  }
  const variants = await tx`select 1 from public.product_variants where variant_id = ${variantId}`
  if (!variants.length) throw new BusinessRuleError('That variant was not found.')
  const clash = await tx<{ variant_id: number }[]>`
    select variant_id from public.channel_product_mappings
    where provider = ${provider} and external_sku = ${externalSku} and variant_id <> ${variantId}
  `
  if (clash.length) throw new BusinessRuleError('That external SKU is mapped to another variant.')
  const rows = await tx`
    insert into public.channel_product_mappings
      (provider, variant_id, external_product_id, external_sku)
    values (${provider}, ${variantId}, ${externalProductId}, ${externalSku})
    on conflict (provider, variant_id) do update
      set external_product_id = excluded.external_product_id,
          external_sku = excluded.external_sku
    returning mapping_id, provider, variant_id, external_product_id, external_sku
  `
  return {
    id: String(rows[0].mapping_id),
    provider: rows[0].provider,
    variantId: String(rows[0].variant_id),
    externalProductId: rows[0].external_product_id,
    externalSku: rows[0].external_sku,
  }
}

async function deleteChannelMapping(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator', 'inventory', 'manager'])
  const mappingId = positiveId(input.mappingId, 'channel mapping')
  const rows = await tx<{ mapping_id: number }[]>`
    delete from public.channel_product_mappings where mapping_id = ${mappingId}
    returning mapping_id
  `
  if (!rows[0]) throw new BusinessRuleError('That channel mapping was not found.')
  return { id: String(mappingId), deleted: true }
}

async function processEmailOutbox(
  _input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, OPERATIONS_ADMIN_ROLES)
  const result = await processEmailOutboxBatch(tx)
  return { processed: result.processed }
}

/** Staff roles allowed by the public.users CHECK constraint. */
const DB_ROLES = [
  'Administrator',
  'Inventory Staff',
  'Sales Staff',
  'Procurement Staff',
  'Manager',
  'Production Staff',
] as const

/** Access states allowed by the public.users CHECK constraint. */
const DB_STATUSES = ['Active', 'Inactive'] as const

function requireAdminClient() {
  try {
    return createSupabaseAdminClient()
  } catch (error) {
    throw new BusinessRuleError(
      error instanceof Error ? error.message : 'Supabase admin access is unavailable.',
    )
  }
}

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '')
    .slice(0, 24)

async function createUserAccount(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator'])
  const name = text(input, 'name')
  const email = text(input, 'email').toLowerCase()
  const password = text(input, 'password')
  const role = text(input, 'role')
  const status =
    typeof input.status === 'string' && (DB_STATUSES as readonly string[]).includes(input.status)
      ? input.status
      : 'Active'

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new BusinessRuleError('Enter a valid email address.')
  }
  if (password.length < 6) {
    throw new BusinessRuleError('Password must be at least 6 characters.')
  }
  if (!(DB_ROLES as readonly string[]).includes(role)) {
    throw new BusinessRuleError('Choose a valid role.')
  }

  const duplicateEmail = await tx`
    select 1 from public.users where lower(email) = ${email}
  `
  if (duplicateEmail.length) throw new BusinessRuleError('That email already has an account.')

  const admin = requireAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  if (error || !data.user) {
    throw new BusinessRuleError(error?.message ?? 'Supabase Auth rejected the new account.')
  }
  const authUserId = data.user.id

  // Unique username derived from the email's local part.
  const base = slugify(email.split('@')[0]) || 'staff'
  const taken = await tx<{ username: string }[]>`
    select username from public.users
    where username = ${base} or username like ${`${base}-%`}
  `
  const used = new Set(taken.map((row) => row.username))
  let username = base
  let suffix = 2
  while (used.has(username)) username = `${base}-${suffix++}`

  try {
    const rows = await tx<{ user_id: string }[]>`
      insert into public.users (auth_id, username, name, email, role, status)
      values (${authUserId}::uuid, ${username}, ${name}, ${email}, ${role}, ${status})
      returning user_id
    `
    return { id: String(rows[0].user_id), username, name, email, role, status }
  } catch (insertError) {
    // The transaction will roll back the staff row, so also remove the auth user.
    try {
      await admin.auth.admin.deleteUser(authUserId)
    } catch (cleanupError) {
      console.error('Could not remove the orphaned Supabase Auth user:', cleanupError)
    }
    throw insertError
  }
}

async function updateUserAccount(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator'])
  const userId = text(input, 'userId')
  const name = optionalText(input, 'name')
  const role = optionalText(input, 'role')
  const status = optionalText(input, 'status')

  if (role && !(DB_ROLES as readonly string[]).includes(role)) {
    throw new BusinessRuleError('Choose a valid role.')
  }
  if (status && !(DB_STATUSES as readonly string[]).includes(status)) {
    throw new BusinessRuleError('Access must be Active or Inactive.')
  }

  const rows = await tx<{ user_id: string; role: string; status: string }[]>`
    select user_id, role, status
    from public.users
    where user_id = ${userId}::uuid
    for update
  `
  const target = rows[0]
  if (!target) throw new BusinessRuleError('That account was not found.')
  if (target.user_id === user!.id && (status === 'Inactive' || (role && role !== target.role))) {
    throw new BusinessRuleError('You cannot deactivate your own account or change your own role.')
  }

  const updated = await tx<{ name: string; role: string; status: string }[]>`
    update public.users set
      name = coalesce(${name ?? null}, name),
      role = coalesce(${role ?? null}, role),
      status = coalesce(${status ?? null}, status)
    where user_id = ${userId}::uuid
    returning name, role, status
  `
  const row = updated[0]
  return { id: userId, name: row.name, role: row.role, status: row.status }
}

async function deleteUserAccount(
  input: Input,
  user: Awaited<ReturnType<typeof getCurrentUser>>,
  tx: Tx,
) {
  requireRole(user!.role as StaffRole, ['administrator'])
  const userId = text(input, 'userId')
  if (userId === user!.id) {
    throw new BusinessRuleError('You cannot delete your own account while signed in.')
  }

  const rows = await tx<{ auth_id: string | null; name: string }[]>`
    select auth_id, name
    from public.users
    where user_id = ${userId}::uuid
    for update
  `
  const target = rows[0]
  if (!target) throw new BusinessRuleError('That account was not found.')

  await tx`
    delete from public.users where user_id = ${userId}::uuid
  `

  if (target.auth_id) {
    try {
      const admin = requireAdminClient()
      await admin.auth.admin.deleteUser(target.auth_id)
    } catch (error) {
      // The staff row is already gone, so the account can no longer sign in.
      // A leftover auth user only wastes a seat in Supabase Auth.
      console.error('Could not remove the Supabase Auth user:', error)
    }
  }
  return { id: userId, name: target.name }
}
