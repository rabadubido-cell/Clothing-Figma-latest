import { getCurrentCustomer } from '@/backend/storefront/data'
import { isWithinReturnWindow } from '@/domain/commerce/rules'
import { BusinessRuleError } from '@/domain/inventory/rules'
import { sql } from '@/lib/db'

const CONDITIONS = ['new', 'damaged', 'wrong_item', 'scam', 'missing_parts', 'other']
const RESOLUTIONS = ['refund', 'exchange', 'replacement']

export async function POST(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) return Response.json({ error: 'Sign in to continue.' }, { status: 401 })

  const input = (await request.json().catch(() => null)) as {
    orderId?: unknown
    reason?: unknown
    condition?: unknown
    customerMessage?: unknown
    resolution?: unknown
    items?: unknown
  } | null
  if (!input) return Response.json({ error: 'Invalid request.' }, { status: 400 })

  const orderId = Number(input.orderId)
  const reason = typeof input.reason === 'string' ? input.reason.trim() : ''
  const condition = typeof input.condition === 'string' ? input.condition : 'other'
  const customerMessage =
    typeof input.customerMessage === 'string' ? input.customerMessage.trim() : ''
  const resolution = typeof input.resolution === 'string' ? input.resolution : 'refund'

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return Response.json({ error: 'Choose a valid order.' }, { status: 400 })
  }
  if (!reason || reason.length > 500) {
    return Response.json({ error: 'Enter a return reason (500 characters or fewer).' }, { status: 400 })
  }
  if (!CONDITIONS.includes(condition)) {
    return Response.json({ error: 'Choose a valid item condition.' }, { status: 400 })
  }
  if (!RESOLUTIONS.includes(resolution)) {
    return Response.json({ error: 'Choose refund, exchange, or replacement.' }, { status: 400 })
  }
  if (customerMessage.length > 500) {
    return Response.json({ error: 'Message must be 500 characters or fewer.' }, { status: 400 })
  }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    return Response.json({ error: 'Select at least one item to return.' }, { status: 400 })
  }

  const requested = new Map<number, number>()
  for (const raw of input.items) {
    if (!raw || typeof raw !== 'object') {
      return Response.json({ error: 'A return item is invalid.' }, { status: 400 })
    }
    const item = raw as { orderItemId?: unknown; quantity?: unknown }
    const orderItemId = Number(item.orderItemId)
    const quantity = Number(item.quantity)
    if (
      !Number.isInteger(orderItemId) ||
      orderItemId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      return Response.json({ error: 'Return quantities must be positive whole numbers.' }, { status: 400 })
    }
    requested.set(orderItemId, (requested.get(orderItemId) ?? 0) + quantity)
  }

  try {
    const result = await sql.begin(async (tx) => {
      const orders = await tx<
        { order_id: number; order_number: string; status: string; delivered_at: string | null }[]
      >`
        select order_id, order_number, status, delivered_at
        from public.customer_orders
        where order_id = ${orderId} and customer_auth_id = ${customer.authId}::uuid
        for update
      `
      const order = orders[0]
      if (!order) throw new BusinessRuleError('That order was not found.')
      if (
        order.status !== 'delivered' ||
        !order.delivered_at ||
        !isWithinReturnWindow(order.delivered_at, new Date())
      ) {
        throw new BusinessRuleError('Returns are allowed only within 7 days of delivery.')
      }

      const ids = [...requested.keys()].sort((a, b) => a - b)
      const lines = await tx<{ order_item_id: number; quantity: number }[]>`
        select order_item_id, quantity
        from public.customer_order_items
        where order_id = ${orderId} and order_item_id = any(${ids})
        for update
      `
      if (lines.length !== requested.size) {
        throw new BusinessRuleError('One or more selected items do not belong to this order.')
      }
      for (const line of lines) {
        const already = await tx<{ requested: string | number }[]>`
          select coalesce(sum(ri.quantity_requested), 0) as requested
          from public.customer_return_items ri
          join public.customer_return_requests r on r.return_id = ri.return_id
          where ri.order_item_id = ${line.order_item_id} and r.status <> 'declined'
        `
        const remaining = line.quantity - Number(already[0]?.requested ?? 0)
        if (requested.get(line.order_item_id)! > remaining) {
          throw new BusinessRuleError('A return quantity exceeds what remains on an item.')
        }
      }

      const rows = await tx<{ return_id: number; return_number: string }[]>`
        insert into public.customer_return_requests
          (order_id, reason, condition, customer_message, resolution,
           requested_by_customer, request_source, status, decided_at)
        values (
          ${orderId}, ${reason}, ${condition}, ${customerMessage || null}, ${resolution},
          ${customer.authId}::uuid, 'customer', 'approved', now()
        )
        returning return_id, return_number
      `
      const returnId = rows[0].return_id
      for (const [orderItemId, quantity] of requested) {
        await tx`
          insert into public.customer_return_items (return_id, order_item_id, quantity_requested, quantity_approved)
          values (${returnId}, ${orderItemId}, ${quantity}, ${quantity})
        `
      }
      await tx`
        insert into public.operations_notifications
          (target_roles, title, message, entity_type, entity_id)
        values (
          ARRAY['sales', 'manager', 'administrator'], 'Customer return request',
          ${`${rows[0].return_number} · ${order.order_number} · ${resolution}`},
          'return', ${returnId}
        )
      `
      return { id: String(returnId), number: rows[0].return_number, status: 'approved' }
    })
    return Response.json({ ok: true, result })
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    console.error('Customer return request failed:', error)
    return Response.json({ error: 'Unable to submit the return request.' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) return Response.json({ error: 'Sign in to continue.' }, { status: 401 })
  const input = (await request.json().catch(() => null)) as { returnId?: unknown } | null
  const returnId = Number(input?.returnId)
  if (!Number.isInteger(returnId) || returnId <= 0) {
    return Response.json({ error: 'Choose a valid return.' }, { status: 400 })
  }
  const rows = await sql`
    update public.customer_return_requests
    set status = 'declined', decision_note = 'Cancelled by customer', updated_at = now()
    where return_id = ${returnId}
      and requested_by_customer = ${customer.authId}::uuid
      and status in ('pending_review', 'approved')
    returning return_id
  `
  if (!rows.length) {
    return Response.json({ error: 'That return can no longer be cancelled.' }, { status: 400 })
  }
  return Response.json({ ok: true })
}
