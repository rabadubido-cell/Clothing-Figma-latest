import { getCurrentCustomer } from '@/backend/storefront/data'
import { assertStockAvailable, calculateOrderTotals } from '@/domain/commerce/rules'
import { isPhilippineCityInProvince } from '@/domain/commerce/philippines-geography'
import { displayedSize, isSizeSystem, type SizeSystem } from '@/domain/catalog/sizing'
import { BusinessRuleError } from '@/domain/inventory/rules'
import { sql } from '@/lib/db'

type CheckoutAddress = {
  label?: unknown
  recipientName?: unknown
  phone?: unknown
  province?: unknown
  city?: unknown
  barangay?: unknown
  streetAddress?: unknown
  postalCode?: unknown
  landmark?: unknown
}

function addressText(address: CheckoutAddress, field: keyof CheckoutAddress, max: number) {
  const value = address[field]
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new BusinessRuleError(
      `Enter a valid ${String(field).replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}.`,
    )
  }
  return value.trim()
}

export async function POST(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer)
    return Response.json({ error: 'Verify your email and sign in to check out.' }, { status: 401 })

  const input = (await request.json().catch(() => null)) as {
    addressId?: unknown
    address?: CheckoutAddress
    items?: unknown
    paymentMethod?: unknown
  } | null
  if (
    !input ||
    !Array.isArray(input.items) ||
    input.items.length === 0 ||
    input.items.length > 50
  ) {
    return Response.json(
      { error: 'Your bag is empty or contains too many lines.' },
      { status: 400 },
    )
  }
  const paymentMethods = ['cod', 'gcash', 'maya', 'maribank'] as const
  if (
    typeof input.paymentMethod !== 'string' ||
    !paymentMethods.includes(input.paymentMethod as (typeof paymentMethods)[number])
  ) {
    return Response.json({ error: 'Choose a supported payment method.' }, { status: 400 })
  }
  const paymentMethod = input.paymentMethod as (typeof paymentMethods)[number]

  const quantities = new Map<number, number>()
  const requestedSizeSystems = new Map<number, SizeSystem>()
  for (const raw of input.items) {
    if (!raw || typeof raw !== 'object') {
      return Response.json({ error: 'One of the bag items is invalid.' }, { status: 400 })
    }
    const item = raw as { variantId?: unknown; quantity?: unknown; sizeSystem?: unknown }
    const variantId = Number(item.variantId)
    const quantity = item.quantity
    if (
      !Number.isInteger(variantId) ||
      variantId <= 0 ||
      typeof quantity !== 'number' ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      quantity > 99
    ) {
      return Response.json(
        { error: 'Bag quantities must be whole numbers from 1 to 99.' },
        { status: 400 },
      )
    }
    if (item.sizeSystem !== undefined && !isSizeSystem(item.sizeSystem)) {
      return Response.json(
        { error: 'One of the selected size systems is invalid.' },
        { status: 400 },
      )
    }
    const existingSystem = requestedSizeSystems.get(variantId)
    if (
      item.sizeSystem !== undefined &&
      existingSystem !== undefined &&
      existingSystem !== item.sizeSystem
    ) {
      return Response.json(
        { error: 'A size cannot be ordered in conflicting size systems.' },
        { status: 400 },
      )
    }
    if (item.sizeSystem !== undefined) {
      requestedSizeSystems.set(variantId, item.sizeSystem)
    }
    quantities.set(variantId, (quantities.get(variantId) ?? 0) + quantity)
  }

  const addressId =
    typeof input.addressId === 'string' && /^\d+$/.test(input.addressId)
      ? Number(input.addressId)
      : null
  let newAddress: Record<string, string> | null = null
  try {
    if (!addressId) {
      const address = input.address
      if (!address || typeof address !== 'object') {
        throw new BusinessRuleError('Choose a saved address or enter a delivery address.')
      }
      newAddress = {
        label:
          typeof address.label === 'string' && address.label.trim()
            ? address.label.trim().slice(0, 50)
            : 'Home',
        recipientName: addressText(address, 'recipientName', 120),
        phone: addressText(address, 'phone', 40),
        province: addressText(address, 'province', 100),
        city: addressText(address, 'city', 100),
        barangay: addressText(address, 'barangay', 100),
        streetAddress: addressText(address, 'streetAddress', 1000),
        postalCode:
          typeof address.postalCode === 'string' ? address.postalCode.trim().slice(0, 20) : '',
        landmark: typeof address.landmark === 'string' ? address.landmark.trim().slice(0, 160) : '',
      }
      if (!isPhilippineCityInProvince(newAddress.province, newAddress.city)) {
        throw new BusinessRuleError(
          'Choose a valid city or municipality for the selected province.',
        )
      }
    }
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    throw error
  }

  try {
    const result = await sql.begin(async (tx) => {
      const addressRows = addressId
        ? await tx<
            {
              recipient_name: string
              phone: string
              province: string
              city: string
              barangay: string
              street_address: string
              postal_code: string | null
              landmark: string | null
            }[]
          >`
            select recipient_name, phone, province, city, barangay, street_address, postal_code, landmark
            from public.customer_addresses
            where address_id = ${addressId} and customer_auth_id = ${customer.authId}::uuid
            for update
          `
        : []
      const saved = addressRows[0]
      if (addressId && !saved)
        throw new BusinessRuleError('That saved address is no longer available.')
      const address = saved
        ? {
            recipientName: saved.recipient_name,
            phone: saved.phone,
            province: saved.province,
            city: saved.city,
            barangay: saved.barangay,
            streetAddress: saved.street_address,
            postalCode: saved.postal_code,
            landmark: saved.landmark,
          }
        : newAddress!

      const zones = await tx<{ zone_id: number; fee: string | number }[]>`
        select z.zone_id, z.shipping_fee as fee
        from public.shipping_zone_provinces p
        join public.shipping_zones z on z.zone_id = p.zone_id
        where lower(trim(p.province_name)) = lower(trim(${address.province}))
          and z.active = true and z.shipping_fee is not null
        limit 1
      `
      const zone = zones[0]
      if (!zone) {
        throw new BusinessRuleError(
          'We do not have a shipping rate for this province yet. Choose another address or contact the shop.',
        )
      }
      const shippingFee = Number(zone.fee)

      if (!saved) {
        await tx`
          insert into public.customer_addresses
            (customer_auth_id, label, recipient_name, phone, province, city, barangay,
             street_address, postal_code, landmark, is_default)
          values (
            ${customer.authId}::uuid, ${newAddress!.label}, ${address.recipientName},
            ${address.phone}, ${address.province}, ${address.city}, ${address.barangay},
            ${address.streetAddress}, ${address.postalCode || null}, ${address.landmark || null},
            not exists (
              select 1 from public.customer_addresses where customer_auth_id = ${customer.authId}::uuid
            )
          )
        `
      }

      const defaultWarehouses = await tx<{ warehouse_id: number }[]>`
        select warehouse_id from public.warehouses
        where active = true
        order by is_default desc, warehouse_id
        limit 1
      `
      const warehouseId = defaultWarehouses[0]?.warehouse_id
      if (!warehouseId) {
        throw new BusinessRuleError('No active fulfillment warehouse is available for checkout.')
      }

      const variantIds = [...quantities.keys()].sort((a, b) => a - b)
      const variants: Array<{
        variant_id: number
        sku: string
        product_name: string
        size_name: string
        size_system: SizeSystem
        equivalents: Record<string, string>
        color: string
        price: string | number
        quantity_on_hand: number
      }> = []
      for (const variantId of variantIds) {
        const rows = await tx<
          Array<{
            variant_id: number
            sku: string
            product_name: string
            size_name: string
            size_system: SizeSystem
            equivalents: Record<string, string>
            color: string
            price: string | number
            quantity_on_hand: number
          }>
        >`
          select
            v.variant_id,
            v.sku,
            p.product_name,
            size.size_name,
            size.size_system,
            coalesce((
              select json_object_agg(eq.size_system, equivalent.size_name)
              from public.product_size_equivalents eq
              join public.sizes equivalent on equivalent.size_id = eq.size_id
              where eq.product_size_id = ps.product_size_id
            ), '{}'::json) as equivalents,
            color.color_name as color,
            v.price,
            coalesce(i.quantity_on_hand, 0) as quantity_on_hand
          from public.product_variants v
          join public.products p on p.product_id = v.product_id
          join public.product_sizes ps on ps.product_size_id = v.product_size_id
          join public.sizes size on size.size_id = ps.size_id
          join public.colors color on color.color_id = v.color_id
          left join public.inventory i
            on i.variant_id = v.variant_id and i.warehouse_id = ${warehouseId}
          where v.variant_id = ${variantId} and v.active = true
          for update of v
        `
        if (!rows.length) throw new BusinessRuleError('A style in your bag is no longer available.')
        variants.push(rows[0])
      }

      const activeReservations = await tx<{ variant_id: number; reserved: string | number }[]>`
        select oi.variant_id, sum(oi.quantity) as reserved
        from public.customer_order_items oi
        join public.customer_orders o on o.order_id = oi.order_id
        where oi.variant_id = any(${variantIds})
          and o.warehouse_id = ${warehouseId}
          and o.status in ('pending_review', 'accepted', 'preparing')
        group by oi.variant_id
      `
      const reservedByVariant = new Map(
        activeReservations.map((reservation) => [
          reservation.variant_id,
          Number(reservation.reserved),
        ]),
      )
      for (const variant of variants) {
        assertStockAvailable(
          variant.quantity_on_hand ?? 0,
          reservedByVariant.get(variant.variant_id) ?? 0,
          quantities.get(variant.variant_id) ?? 0,
        )
      }

      const totals = calculateOrderTotals(
        variants.map((variant) => ({
          quantity: quantities.get(variant.variant_id) ?? 0,
          unitPrice: Number(variant.price),
        })),
        shippingFee,
      )
      const orders = await tx<{ order_id: number; order_number: string }[]>`
        insert into public.customer_orders (
          source, customer_auth_id, customer_name, customer_email, customer_phone,
          recipient_name, shipping_phone, province, city, barangay, street_address,
          postal_code, landmark, shipping_zone_id, shipping_fee, subtotal, total_amount,
          payment_method, payment_status, status, warehouse_id
        ) values (
          'website', ${customer.authId}::uuid, ${customer.fullName}, ${customer.email},
          ${customer.phone}, ${address.recipientName}, ${address.phone}, ${address.province},
          ${address.city}, ${address.barangay}, ${address.streetAddress}, ${address.postalCode},
          ${address.landmark}, ${zone.zone_id}, ${totals.shippingFee}, ${totals.subtotal},
          ${totals.total}, ${paymentMethod}, 'pending', 'pending_review', ${warehouseId}
        ) returning order_id, order_number
      `
      const order = orders[0]
      await tx`
        insert into public.payment_transactions
          (order_id, provider, provider_payment_id, amount, currency, method, status)
        values (
          ${order.order_id}, 'simulated-payment', ${`checkout-${order.order_number}`},
          ${totals.total}, 'PHP', ${paymentMethod}, 'pending'
        )
        on conflict (provider, provider_payment_id) do nothing
      `
      for (const variant of variants) {
        const orderQuantity = quantities.get(variant.variant_id)
        if (!orderQuantity) throw new BusinessRuleError('A bag item has an invalid quantity.')
        const sizeSnapshot = displayedSize(
          variant.size_name,
          variant.size_system,
          variant.equivalents,
          requestedSizeSystems.get(variant.variant_id) ?? variant.size_system,
        )
        await tx`
          insert into public.customer_order_items (
            order_id, variant_id, product_name, sku, size, size_system, color, quantity, unit_price
          ) values (
            ${order.order_id}, ${variant.variant_id}, ${variant.product_name}, ${variant.sku},
            ${sizeSnapshot.label}, ${sizeSnapshot.system},
            ${variant.color}, ${orderQuantity},
            ${Number(variant.price)}
          )
        `
      }
      await tx`
        insert into public.customer_order_events
          (order_id, to_status, actor_type, actor_auth_id, note)
        values (${order.order_id}, 'pending_review', 'customer', ${customer.authId}::uuid, 'Website checkout')
      `
      await tx`
        insert into public.operations_notifications
          (target_roles, title, message, entity_type, entity_id)
        values (
          ARRAY['sales', 'manager', 'administrator'],
          'Website order needs review',
          ${`${order.order_number} · ${customer.fullName}`},
          'customer_order',
          ${order.order_id}
        )
      `
      return {
        number: order.order_number,
        total: totals.total,
        shippingFee: totals.shippingFee,
      }
    })
    return Response.json({ ok: true, result })
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    console.error('Customer order creation failed:', error)
    return Response.json(
      { error: 'Unable to place the order. No changes were saved.' },
      { status: 500 },
    )
  }
}

export async function PATCH(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) return Response.json({ error: 'Sign in to continue.' }, { status: 401 })
  const input = (await request.json().catch(() => null)) as { orderId?: unknown } | null
  const orderId = Number(input?.orderId)
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return Response.json({ error: 'Choose a valid order.' }, { status: 400 })
  }
  const rows = await sql`
    update public.customer_orders
    set status = 'delivered',
        delivered_at = coalesce(delivered_at, now()),
        status_updated_at = now(),
        updated_at = now()
    where order_id = ${orderId}
      and customer_auth_id = ${customer.authId}::uuid
      and status = 'in_transit'
    returning order_id
  `
  if (!rows.length) {
    return Response.json(
      { error: 'That order cannot be marked received yet.' },
      { status: 400 },
    )
  }
  return Response.json({ ok: true })
}
