import 'server-only'
import { sql } from '@/lib/db'
import { createSupabaseAuthStatelessClient } from '@/lib/supabase'
import type { AppUser } from '@/backend/access/staff'
import { movementClass, reorderPointFor } from '@/domain/inventory/rules'

/**
 * Reads all operational data for the UI from the Supabase `public` schema.
 *
 * Tables: users, categories, products, product_variants, inventory,
 * inventory_transactions, sales, sale_items, suppliers, supplier_products,
 * purchase_orders, purchase_order_items, po_receipts.
 *
 * The reads are grouped into three SQL statements (catalog, activity,
 * supply chain) so a page load costs three pooled round-trips instead of
 * nine. Sections without backing tables (locations, transfers, materials,
 * work orders, integrations) return empty lists and render as empty states.
 */

const toNumber = (value: unknown) => {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const toISO = (value: unknown) => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Transaction remarks follow `reason :: reference`; tolerate legacy rows. */
const splitRemarks = (remarks: string | null): { reason: string; reference: string } => {
  const value = (remarks ?? '').trim()
  if (!value) return { reason: '', reference: '' }
  const separator = value.indexOf(' :: ')
  if (separator === -1) return { reason: value, reference: '' }
  return { reason: value.slice(0, separator).trim(), reference: value.slice(separator + 4).trim() }
}

const CHANNEL_ALIASES: Array<[RegExp, string]> = [
  [/tiktok/i, 'TikTok Shop'],
  [/shopee/i, 'Shopee'],
  [/lazada/i, 'Lazada'],
  [/instagram|\big\b/i, 'Instagram'],
  [/website|online|store|web/i, 'Online Store'],
]

/** Collapse channel spellings ("Website", "online", …) into canonical labels. */
function normalizeChannel(value: string) {
  const raw = (value ?? '').trim()
  for (const [pattern, label] of CHANNEL_ALIASES) {
    if (pattern.test(raw)) return label
  }
  return raw || 'Online Store'
}

const transactionTypeMap: Record<string, string> = {
  SALE: 'sale',
  CANCELLATION: 'cancellation',
  RETURN: 'return',
  RECEIPT: 'receipt',
  ADJUSTMENT: 'adjustment',
}

const poStatusMap: Record<string, string> = {
  Draft: 'draft',
  'Pending Approval': 'pending-approval',
  Approved: 'approved',
  Ordered: 'ordered',
  'Partially Received': 'partially-received',
  Received: 'received',
}

export type OperationsData = Awaited<ReturnType<typeof getOperationsData>>

type ProductImage = {
  id: string
  url: string
  altText: string
  optimized: boolean
}

type CatalogImageRow = {
  id: string | number
  storagePath: string
  altText: string
}

export async function getOperationsData(_user?: AppUser, section?: string) {
  const needsCatalog = !section || ['dashboard','products','inventory','materials-production','warehouses','sales-returns','suppliers','purchase-orders','planning','reports','scan'].includes(section)
  const needsActivity = !section || ['dashboard','inventory','sales-returns','planning','reports','scan'].includes(section)
  const needsSupply = !section || ['dashboard','products','inventory','materials-production','warehouses','couriers','sales-returns','suppliers','purchase-orders','planning','reports','integrations','users','scan'].includes(section)
  const needsOrders = !section || ['dashboard','sales-returns','reports'].includes(section)
  const needsReturns = !section || ['dashboard','sales-returns','reports'].includes(section)
  const [catalog, activity, supply, customerOrders, customerReturns, notifications] =
    await Promise.all([
      needsCatalog ? getCatalog() : Promise.resolve({ categories: [], products: [], sizeOptions: [], colors: [], sizeGroups: [], variants: [] } as Awaited<ReturnType<typeof getCatalog>>),
      needsActivity ? getActivity() : Promise.resolve({ transactions: [], sales: [], stockTimeline: [], salesAnalytics: [] } as Awaited<ReturnType<typeof getActivity>>),
      needsSupply ? getSupplyChain() : Promise.resolve({ suppliers: [], supplierProducts: [], purchaseOrders: [], receipts: [], users: [], warehouses: [], locationInventory: [], transfers: [], materials: [], workOrders: [], integrations: [], channelMappings: [], emailOutbox: [], webhookEvents: [], couriers: [], plans: [] } as Awaited<ReturnType<typeof getSupplyChain>>),
      needsOrders ? getCustomerOrders() : Promise.resolve([] as Awaited<ReturnType<typeof getCustomerOrders>>),
      needsReturns ? getCustomerReturns() : Promise.resolve([] as Awaited<ReturnType<typeof getCustomerReturns>>),
      _user ? getNotifications(_user) : Promise.resolve([] as Awaited<ReturnType<typeof getNotifications>>),
    ])

  const productRows = catalog.products.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.category,
    audience: product.audience,
    styleCode: product.id,
    status: catalog.variants.some((variant) => variant.productId === product.id && variant.isActive)
      ? 'Active'
      : 'Inactive',
    description: product.description,
  }))

  const leadTimeByVariant = new Map<string, number>()
  for (const supplierProduct of supply.supplierProducts) {
    if (leadTimeByVariant.has(supplierProduct.variantId)) continue
    const supplier = supply.suppliers.find((item) => item.id === supplierProduct.supplierId)
    if (supplier) leadTimeByVariant.set(supplierProduct.variantId, supplier.leadTime)
  }

  const variantRows = catalog.variants.map((variant) => {
    const product = productRows.find((item) => item.id === variant.productId)
    const leadTimeDays = leadTimeByVariant.get(variant.id) ?? 7
    return {
      id: variant.id,
      productId: variant.productId,
      productSizeId: variant.productSizeId,
      sizeOptionId: String(variant.sizeOptionId),
      canEditSizeColor: variant.canEditSizeColor,
      sku: variant.sku,
      product: product?.name ?? `Product ${variant.productId}`,
      styleCode: product?.styleCode ?? variant.productId,
      size: variant.size,
      color: variant.color,
      isActive: variant.isActive,
      images: variant.images,
      stock: variant.stock,
      reserved: variant.reserved,
      available: Math.max(0, variant.stock - variant.reserved),
      inbound: variant.inbound,
      recentSales: variant.recentSales,
      reorderPoint: reorderPointFor({
        unitsSold30Days: variant.recentSales,
        leadTimeDays,
        safetyStock: variant.safetyStock,
      }),
      safetyStock: variant.safetyStock,
      price: variant.price,
      cost: variant.cost,
      movement:
        movementClass(variant.recentSales) === 'fast-moving'
          ? 'Fast-moving'
          : movementClass(variant.recentSales) === 'normal'
            ? 'Normal'
            : 'Slow-moving',
    }
  })

  return {
    categories: catalog.categories,
    products: productRows,
    variants: variantRows,
    sizeOptions: catalog.sizeOptions,
    colors: catalog.colors,
    sizeGroups: catalog.sizeGroups,
    transactions: activity.transactions.map((item) => {
      const { reason, reference } = splitRemarks(item.remarks)
      return {
        id: item.id,
        date: item.date,
        sku: item.sku,
        type: transactionTypeMap[item.type] ?? item.type.toLowerCase(),
        quantity: item.quantity,
        balance: item.balance,
        reference,
        reason,
      }
    }),
    sales: activity.sales,
    customerOrders,
    customerReturns,
    notifications,
    suppliers: supply.suppliers,
    supplierProducts: supply.supplierProducts,
    purchaseOrders: supply.purchaseOrders,
    receipts: supply.receipts,
    users: supply.users,
    stockTimeline: activity.stockTimeline,
    salesAnalytics: activity.salesAnalytics,
    locations: supply.warehouses.map((warehouse) => ({
      id: warehouse.id,
      name: warehouse.name,
      code: warehouse.code,
      address: warehouse.address,
      contactPerson: warehouse.contactPerson,
      contactPhone: warehouse.contactPhone,
      isDefault: warehouse.isDefault,
      active: warehouse.active,
    })),
    locationInventory: supply.locationInventory,
    transfers: supply.transfers,
    materials: supply.materials,
    workOrders: supply.workOrders,
    integrations: supply.integrations,
    channelMappings: supply.channelMappings,
    emailOutbox: supply.emailOutbox,
    webhookEvents: supply.webhookEvents,
    couriers: supply.couriers,
    plans: supply.plans,
  }
}

async function getCustomerOrders() {
  const rows = await sql<
    {
      id: string | number
      number: string
      source: string
      externalReference: string | null
      customerName: string
      customerEmail: string
      recipientName: string
      shippingPhone: string
      province: string
      city: string
      barangay: string
      streetAddress: string
      postalCode: string | null
      landmark: string | null
      subtotal: number | string
      shippingFee: number | string
      total: number | string
      paymentMethod: string
      paymentStatus: string
      status: string
      createdAt: Date | string
      deliveredAt: Date | string | null
      courierName: string | null
      trackingNumber: string | null
      refundAmount: number | string
      refundReference: string | null
      items: Array<{
        id: string | number
        productName: string
        sku: string
        size: string
        sizeSystem: string | null
        color: string
        quantity: number
        unitPrice: number | string
      }>
    }[]
  >`
      select
        o.order_id as id,
        o.order_number as number,
        o.source,
        o.external_reference as "externalReference",
        o.customer_name as "customerName",
        o.customer_email as "customerEmail",
        o.recipient_name as "recipientName",
        o.shipping_phone as "shippingPhone",
        o.province,
        o.city,
        o.barangay,
        o.street_address as "streetAddress",
        o.postal_code as "postalCode",
        o.landmark,
        o.subtotal,
        o.shipping_fee as "shippingFee",
        o.total_amount as total,
        o.payment_method as "paymentMethod",
        o.payment_status as "paymentStatus",
        o.status,
        o.created_at as "createdAt",
        o.delivered_at as "deliveredAt",
        o.courier_name as "courierName",
        o.tracking_number as "trackingNumber",
        o.refund_amount as "refundAmount",
        o.refund_reference as "refundReference",
        coalesce((
          select json_agg(json_build_object(
            'id', i.order_item_id,
            'productName', i.product_name,
            'sku', i.sku,
            'size', i.size,
            'sizeSystem', i.size_system,
            'color', i.color,
            'quantity', i.quantity,
            'unitPrice', i.unit_price
          ) order by i.order_item_id)
          from public.customer_order_items i
          where i.order_id = o.order_id
        ), '[]'::json) as items
      from public.customer_orders o
      order by o.created_at desc, o.order_id desc
      limit 100
    `
  return rows.map((order) => ({
    ...order,
    id: String(order.id),
    createdAt: toISO(order.createdAt) ?? new Date().toISOString(),
    deliveredAt: toISO(order.deliveredAt),
    subtotal: toNumber(order.subtotal),
    shippingFee: toNumber(order.shippingFee),
    total: toNumber(order.total),
    refundAmount: toNumber(order.refundAmount),
    items: order.items.map((item) => ({
      ...item,
      id: String(item.id),
      quantity: toNumber(item.quantity),
      unitPrice: toNumber(item.unitPrice),
    })),
  }))
}

async function getCustomerReturns() {
  const rows = await sql<
    {
      id: string | number
      number: string
      orderId: string | number
      orderNumber: string
      status: string
      reason: string
      condition: string
      resolution: string
      customerMessage: string | null
      decisionNote: string | null
      refundAmount: number | string
      refundReference: string | null
      requestedAt: Date | string
      items: Array<{
        id: string | number
        orderItemId: string | number
        productName: string
        sku: string
        size: string
        sizeSystem: string | null
        color: string
        unitPrice: number | string
        quantityRequested: number
        quantityApproved: number
        quantityReceived: number
        quantityResalable: number
        conditionNotes: string | null
      }>
    }[]
  >`
    select
      r.return_id as id,
      r.return_number as number,
      o.order_id as "orderId",
      o.order_number as "orderNumber",
      r.status,
      r.reason,
      r.condition,
      r.resolution,
      r.customer_message as "customerMessage",
      r.decision_note as "decisionNote",
      r.refund_amount as "refundAmount",
      r.refund_reference as "refundReference",
      r.requested_at as "requestedAt",
      coalesce((
        select json_agg(json_build_object(
          'id', ri.return_item_id,
          'orderItemId', oi.order_item_id,
          'productName', oi.product_name,
          'sku', oi.sku,
          'size', oi.size,
          'sizeSystem', oi.size_system,
          'color', oi.color,
          'unitPrice', oi.unit_price,
          'quantityRequested', ri.quantity_requested,
          'quantityApproved', ri.quantity_approved,
          'quantityReceived', ri.quantity_received,
          'quantityResalable', ri.quantity_resalable,
          'conditionNotes', ri.condition_notes
        ) order by ri.return_item_id)
        from public.customer_return_items ri
        join public.customer_order_items oi on oi.order_item_id = ri.order_item_id
        where ri.return_id = r.return_id
      ), '[]'::json) as items
    from public.customer_return_requests r
    join public.customer_orders o on o.order_id = r.order_id
    order by r.requested_at desc, r.return_id desc
    limit 100
  `
  return rows.map((item) => ({
    ...item,
    id: String(item.id),
    orderId: String(item.orderId),
    requestedAt: toISO(item.requestedAt) ?? new Date().toISOString(),
    refundAmount: toNumber(item.refundAmount),
    items: item.items.map((line) => ({
      ...line,
      id: String(line.id),
      orderItemId: String(line.orderItemId),
      unitPrice: toNumber(line.unitPrice),
      quantityRequested: toNumber(line.quantityRequested),
      quantityApproved: toNumber(line.quantityApproved),
      quantityReceived: toNumber(line.quantityReceived),
      quantityResalable: toNumber(line.quantityResalable),
    })),
  }))
}

async function getNotifications(user?: AppUser) {
  if (!user) return []
  const rows = await sql<
    {
      id: string | number
      title: string
      message: string
      entityType: 'customer_order' | 'purchase_order' | 'return'
      entityId: number
      createdAt: Date | string
      readAt: Date | string | null
    }[]
  >`
    select
      n.notification_id as id,
      n.title,
      n.message,
      n.entity_type as "entityType",
      n.entity_id as "entityId",
      n.created_at as "createdAt",
      r.read_at as "readAt"
    from public.operations_notifications n
    left join public.operations_notification_reads r
      on r.notification_id = n.notification_id and r.user_id = ${user.id}::uuid
    where n.target_roles @> ARRAY[${user.role}]::text[]
    order by n.created_at desc, n.notification_id desc
    limit 25
  `
  return rows.map((row) => ({
    ...row,
    id: String(row.id),
    createdAt: toISO(row.createdAt) ?? new Date().toISOString(),
    readAt: toISO(row.readAt),
  }))
}

type CatalogRow = {
  categories: Array<{ id: string; name: string }>
  products: Array<{
    id: string
    name: string
    category: string
    description: string
    audience: string | null
  }>
  sizeOptions: Array<{ id: string; name: string; system: string; sortOrder: number }>
  colors: Array<{ id: string; name: string }>
  sizeGroups: Array<{
    id: string
    productId: string
    size: string
    sizeSystem: string
    equivalents: Record<string, string>
  }>
  variants: Array<{
    id: string
    productId: string
    productSizeId: string
    sizeOptionId: string
    sku: string
    size: string
    sizeSystem: string
    color: string
    price: number
    cost: number
    stock: number
    reorderPoint: number
    safetyStock: number
    recentSales: number
    inbound: number
    reserved: number
    isActive: boolean
    canEditSizeColor: boolean
    images: ProductImage[]
  }>
}

async function getCatalog(): Promise<CatalogRow> {
  const imageStorage = createSupabaseAuthStatelessClient().storage.from('product-images')
  const rows = await sql<
    {
      categories: CatalogRow['categories']
      products: CatalogRow['products']
      sizeOptions: CatalogRow['sizeOptions']
      colors: CatalogRow['colors']
      sizeGroups: CatalogRow['sizeGroups']
      variants: Array<
        Omit<CatalogRow['variants'][number], 'images'> & { images: CatalogImageRow[] }
      >
    }[]
  >`
    with variant_rows as (
      select
        v.variant_id,
        v.product_id,
        ps.product_size_id,
        ps.size_id,
        v.sku,
        size.size_name,
        size.size_system,
        color.color_name,
        v.active as is_active,
        v.price,
        v.cost,
        coalesce(i.quantity_on_hand, 0) as stock,
        coalesce(i.reorder_point, 10) as reorder_point,
        coalesce(i.safety_stock, 5) as safety_stock,
        not exists (
          select 1 from public.sale_items si where si.variant_id = v.variant_id
        )
        and not exists (
          select 1 from public.customer_order_items oi where oi.variant_id = v.variant_id
        )
        and not exists (
          select 1 from public.purchase_order_items poi where poi.variant_id = v.variant_id
        )
        and not exists (
          select 1 from public.inventory_transactions t where t.variant_id = v.variant_id
        )
        and coalesce(i.quantity_on_hand, 0) = 0 as can_edit_size_color,
        coalesce((
          select sum(oi.quantity)
          from public.customer_order_items oi
          join public.customer_orders o on o.order_id = oi.order_id
          where oi.variant_id = v.variant_id
            and o.status in ('pending_review', 'accepted', 'preparing')
        ), 0) as reserved,
        coalesce((
          select sum(si.quantity)
          from public.sale_items si
          join public.sales s on s.sale_id = si.sale_id
          where si.variant_id = v.variant_id
            and s.status = 'Completed'
            and s.sale_date >= now() - interval '30 days'
        ), 0) as recent_sales,
        coalesce((
          select sum(
            poi.quantity_ordered - coalesce((
              select sum(r.quantity_received)
              from public.po_receipts r
              where r.po_item_id = poi.po_item_id and r.status = 'Accepted'
            ), 0)
          )
          from public.purchase_order_items poi
          join public.purchase_orders po on po.purchase_order_id = poi.purchase_order_id
          where poi.variant_id = v.variant_id
            and po.status in ('Ordered', 'Partially Received')
        ), 0) as inbound
      from public.product_variants v
      join public.product_sizes ps on ps.product_size_id = v.product_size_id
      join public.sizes size on size.size_id = ps.size_id
      join public.colors color on color.color_id = v.color_id
      left join (
        select
          variant_id,
          sum(quantity_on_hand) as quantity_on_hand,
          sum(reorder_point) as reorder_point,
          sum(safety_stock) as safety_stock
        from public.inventory
        group by variant_id
      ) i on i.variant_id = v.variant_id
      order by v.variant_id
      limit 200
    )
    select
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object('id', c.category_id, 'name', c.category_name) as obj
        from public.categories c
        order by c.category_name
        limit 100
      ) x) as categories,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', p.product_id,
          'name', p.product_name,
          'category', coalesce(c.category_name, 'Uncategorized'),
          'description', coalesce(p.description, ''),
          'audience', to_jsonb(p)->>'audience'
        ) as obj
        from public.products p
        left join public.categories c on c.category_id = p.category_id
        order by p.created_at desc, p.product_id desc
        limit 100
      ) x) as products,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', s.size_id,
          'name', s.size_name,
          'system', s.size_system,
          'sortOrder', s.sort_order
        ) as obj
        from public.sizes s
        order by s.size_system, s.sort_order, s.size_name
        limit 500
      ) x) as "sizeOptions",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object('id', c.color_id, 'name', c.color_name) as obj
        from public.colors c
        order by c.color_name
        limit 200
      ) x) as colors,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', ps.product_size_id,
          'productId', ps.product_id,
          'size', s.size_name,
          'sizeSystem', s.size_system,
          'equivalents', coalesce((
            select json_object_agg(eq.size_system, equivalent.size_name)
            from public.product_size_equivalents eq
            join public.sizes equivalent on equivalent.size_id = eq.size_id
            where eq.product_size_id = ps.product_size_id
          ), '{}'::json)
        ) as obj
        from public.product_sizes ps
        join public.sizes s on s.size_id = ps.size_id
        order by ps.product_id, s.size_system, s.sort_order, s.size_name
      ) x) as "sizeGroups",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', vr.variant_id,
          'productId', vr.product_id,
          'productSizeId', vr.product_size_id,
          'sizeOptionId', vr.size_id,
          'sku', vr.sku,
          'size', vr.size_name,
          'sizeSystem', vr.size_system,
          'color', vr.color_name,
          'isActive', vr.is_active,
          'price', vr.price,
          'cost', vr.cost,
          'stock', vr.stock,
          'reserved', vr.reserved,
          'reorderPoint', vr.reorder_point,
          'safetyStock', vr.safety_stock,
          'canEditSizeColor', vr.can_edit_size_color,
          'recentSales', vr.recent_sales,
          'inbound', vr.inbound,
          'images', coalesce((
            select json_agg(json_build_object(
              'id', img.product_image_id,
              'storagePath', img.storage_path,
              'altText', img.alt_text
            ) order by img.sort_order, img.product_image_id)
            from public.product_images img
            where img.variant_id = vr.variant_id
          ), '[]'::json)
        ) as obj
        from variant_rows vr
      ) x) as variants
  `
  const row = rows[0]
  return {
    categories: (row?.categories ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
    })),
    products: (row?.products ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
      category: item.category,
      description: item.description ?? '',
      audience: item.audience ?? null,
    })),
    sizeOptions: (row?.sizeOptions ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
      system: item.system,
      sortOrder: toNumber(item.sortOrder),
    })),
    colors: (row?.colors ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
    })),
    sizeGroups: (row?.sizeGroups ?? []).map((item) => ({
      id: String(item.id),
      productId: String(item.productId),
      size: item.size,
      sizeSystem: item.sizeSystem,
      equivalents: item.equivalents ?? {},
    })),
    variants: (row?.variants ?? []).map((item) => ({
      id: String(item.id),
      productId: String(item.productId),
      productSizeId: String(item.productSizeId),
      sizeOptionId: String(item.sizeOptionId),
      sku: item.sku,
      size: item.size,
      sizeSystem: item.sizeSystem,
      color: item.color,
      price: toNumber(item.price),
      cost: toNumber(item.cost),
      stock: toNumber(item.stock),
      reserved: toNumber(item.reserved),
      reorderPoint: toNumber(item.reorderPoint),
      safetyStock: toNumber(item.safetyStock),
      recentSales: toNumber(item.recentSales),
      inbound: toNumber(item.inbound),
      isActive: item.isActive,
      canEditSizeColor: item.canEditSizeColor,
      images: (item.images ?? []).map((image) => ({
        id: String(image.id),
        url: imageStorage.getPublicUrl(image.storagePath).data.publicUrl,
        altText: image.altText,
        optimized: false,
      })),
    })),
  }
}

type ActivityRow = {
  transactions: Array<{
    id: string
    type: string
    quantity: number
    remarks: string | null
    date: string
    sku: string
    balance: number
  }>
  sales: Array<{
    id: string
    reference: string
    channel: string
    date: string
    status: string
    total: number
    items: Array<{ id: string; sku: string; quantity: number; returned: number }>
  }>
  totalStock: number | string
  dailyChanges: Array<{ day: string; net: number }>
  salesAnalytics: Array<{
    month: string
    category: string
    grossRevenue: number
    returnedRevenue: number
    netRevenue: number
    salesCount: number
  }>
}

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Units on hand for each of the last 30 days, reconstructed from the ledger. */
function buildStockTimeline(
  currentTotal: number,
  changes: Array<{ day: string; net: number }>,
  supply: Array<{ day: string; inbound: number; reserved: number }> = [],
) {
  const netByDay = new Map<string, number>()
  for (const change of changes) {
    netByDay.set(change.day, (netByDay.get(change.day) ?? 0) + toNumber(change.net))
  }
  const supplyByDay = new Map(supply.map((entry) => [entry.day, entry]))
  const totalNet = [...netByDay.values()].reduce((sum, net) => sum + net, 0)
  const timeline: Array<{ date: string; onHand: number; inbound: number; reserved: number }> = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  let onHand = currentTotal - totalNet
  const start = new Date(today)
  start.setDate(start.getDate() - 29)
  for (let day = new Date(start); day <= today; day.setDate(day.getDate() + 1)) {
    const key = dayKey(day)
    onHand += netByDay.get(key) ?? 0
    const entry = supplyByDay.get(key)
    timeline.push({
      date: key,
      onHand: Math.max(0, onHand),
      inbound: entry?.inbound ?? 0,
      reserved: entry?.reserved ?? 0,
    })
  }
  return timeline
}

async function getActivity() {
  const rows = await sql<
    {
      transactions: ActivityRow['transactions']
      sales: ActivityRow['sales']
      totalStock: ActivityRow['totalStock']
      dailyChanges: ActivityRow['dailyChanges']
      salesAnalytics: ActivityRow['salesAnalytics']
    }[]
  >`
    with txn as (
      select
        t.transaction_id,
        t.transaction_type,
        t.quantity,
        t.remarks,
        t.transaction_date,
        v.sku,
        sum(t.quantity) over (
          partition by t.variant_id, t.warehouse_id
          order by t.transaction_date, t.transaction_id
          rows between unbounded preceding and current row
        ) as balance
      from public.inventory_transactions t
      join public.product_variants v on v.variant_id = t.variant_id
      order by t.transaction_date desc, t.transaction_id desc
      limit 100
    ),
    sale_list as (
      select * from public.sales
      order by sale_date desc, sale_id desc
      limit 100
    ),
    sale_item_rows as (
      select
        si.sale_id,
        si.sale_item_id,
        si.quantity,
        v.sku,
        coalesce((
          select sum(t.quantity)
          from public.inventory_transactions t
          where t.variant_id = si.variant_id
            and t.transaction_type = 'RETURN'
            and (t.remarks like '% :: SALE_ITEM:' || si.sale_item_id
              or t.remarks like 'SALE_ITEM:' || si.sale_item_id || ' ::%')
        ), 0) as returned
      from public.sale_items si
      join public.product_variants v on v.variant_id = si.variant_id
      where si.sale_id in (select sale_id from sale_list)
    ),
    daily as (
      select
        date_trunc('day', transaction_date)::date as day,
        sum(quantity)::int as net
      from public.inventory_transactions
      where transaction_date >= now() - interval '30 days'
      group by 1
    ),
    chart_sales as (
      select
        date_trunc('month', s.sale_date)::date as month,
        coalesce(c.category_name, 'Uncategorized') as category,
        s.sale_id,
        si.quantity * si.unit_price as gross_revenue,
        case
          when lower(s.status) = 'returned' then si.quantity * si.unit_price
          else least(
            si.quantity,
            greatest(coalesce((
              select sum(t.quantity)
              from public.inventory_transactions t
              where t.transaction_type = 'RETURN'
                and (t.remarks like '% :: SALE_ITEM:' || si.sale_item_id
                  or t.remarks like 'SALE_ITEM:' || si.sale_item_id || ' ::%')
            ), 0), 0)
          ) * si.unit_price
        end as returned_revenue
      from public.sales s
      join public.sale_items si on si.sale_id = s.sale_id
      join public.product_variants v on v.variant_id = si.variant_id
      join public.products p on p.product_id = v.product_id
      left join public.categories c on c.category_id = p.category_id
      where s.sale_date >= date_trunc('month', now()) - interval '35 months'
        and s.sale_date < date_trunc('month', now()) + interval '1 month'
        and lower(s.status) not in ('cancelled', 'void', 'voided')
    ),
    chart_month_category as (
      select
        month,
        category,
        sum(gross_revenue) as gross_revenue,
        sum(returned_revenue) as returned_revenue,
        sum(gross_revenue - returned_revenue) as net_revenue,
        count(distinct sale_id) as sales_count
      from chart_sales
      group by month, category
    )
    select
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', t.transaction_id,
          'type', t.transaction_type,
          'quantity', t.quantity,
          'remarks', t.remarks,
          'date', t.transaction_date,
          'sku', t.sku,
          'balance', t.balance
        ) as obj
        from txn t
      ) x) as transactions,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', s.sale_id,
          'reference', s.order_reference,
          'channel', s.channel,
          'date', s.sale_date,
          'status', s.status,
          'total', s.total_amount,
          'items', coalesce((
            select json_agg(json_build_object(
              'id', i.sale_item_id,
              'sku', i.sku,
              'quantity', i.quantity,
              'returned', i.returned
            ) order by i.sale_item_id)
            from sale_item_rows i
            where i.sale_id = s.sale_id
          ), '[]'::json)
        ) as obj
        from sale_list s
      ) x) as sales,
      (select coalesce(sum(quantity_on_hand), 0) from public.inventory) as "totalStock",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'net', d.net) as obj
        from daily d
        order by d.day
      ) x) as "dailyChanges",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'month', to_char(c.month, 'YYYY-MM-DD'),
          'category', c.category,
          'grossRevenue', c.gross_revenue,
          'returnedRevenue', c.returned_revenue,
          'netRevenue', c.net_revenue,
          'salesCount', c.sales_count
        ) as obj
        from chart_month_category c
        order by c.month, c.category
      ) x) as "salesAnalytics"
  `
  const row = rows[0]
  const totalStock = toNumber(row?.totalStock)
  let supplySeries: Array<{ day: string; inbound: number; reserved: number }> = []
  try {
    supplySeries = await sql<{ day: string; inbound: number; reserved: number }[]>`
      with days as (
        select generate_series(
          (current_date - interval '29 days')::date, current_date, interval '1 day'
        )::date as day
      )
      select
        to_char(d.day, 'YYYY-MM-DD') as day,
        coalesce((
          select sum(poi.quantity_ordered - poi.quantity_received)
          from public.purchase_order_items poi
          join public.purchase_orders po on po.purchase_order_id = poi.purchase_order_id
          where po.created_at::date <= d.day
            and po.status not in ('Received', 'Cancelled', 'Rejected')
        ), 0)::int as inbound,
        coalesce((
          select sum(coi.quantity)
          from public.customer_order_items coi
          join public.customer_orders o on o.order_id = coi.order_id
          where o.created_at::date <= d.day
            and (o.delivered_at is null or o.delivered_at::date > d.day)
            and o.status in ('pending_review', 'accepted', 'preparing', 'in_transit')
        ), 0)::int as reserved
      from days d
      order by d.day
    `
  } catch {
    supplySeries = []
  }
  return {
    transactions: (row?.transactions ?? []).map((item) => ({
      id: String(item.id),
      type: item.type,
      quantity: toNumber(item.quantity),
      remarks: item.remarks,
      date: toISO(item.date) ?? new Date().toISOString(),
      sku: item.sku,
      balance: toNumber(item.balance),
    })),
    sales: (row?.sales ?? []).map((item) => ({
      id: String(item.id),
      reference: item.reference,
      channel: normalizeChannel(item.channel),
      date: toISO(item.date) ?? new Date().toISOString(),
      status: (item.status ?? '').toLowerCase(),
      total: toNumber(item.total),
      syncStatus: 'Manual',
      itemCount: (item.items ?? []).reduce((sum, line) => sum + toNumber(line.quantity), 0),
      items: (item.items ?? []).map((line) => ({
        id: String(line.id),
        sku: line.sku,
        quantity: toNumber(line.quantity),
        returnedQuantity: toNumber(line.returned),
      })),
    })),
    stockTimeline: buildStockTimeline(totalStock, row?.dailyChanges ?? [], supplySeries),
    salesAnalytics: (row?.salesAnalytics ?? []).map((item) => ({
      month: item.month,
      category: item.category,
      grossRevenue: toNumber(item.grossRevenue),
      returnedRevenue: toNumber(item.returnedRevenue),
      netRevenue: toNumber(item.netRevenue),
      salesCount: toNumber(item.salesCount),
    })),
  }
}

type SupplyRow = {
  suppliers: Array<{
    id: string
    name: string
    contact: string | null
    phone: string
    leadTime: number
    status: string
    province: string | null
    city: string | null
  }>
  couriers: Array<{
    id: string
    name: string
    code: string
    prefix: string
    contact: string | null
    active: boolean
    isDefault: boolean
  }>
  plans: Array<{
    id: string
    name: string
    periodStart: string | null
    periodEnd: string | null
    status: string
    notes: string | null
    createdAt: string
    items: Array<{
      variantId: string
      sku: string
      product: string
      plannedQuantity: number
      reason: string | null
    }>
  }>
  supplierProducts: Array<{
    id: string
    supplierId: string
    isExclusive: boolean
    variantId: string
    productId: string
    product: string
    category: string
    sku: string
    size: string
    color: string
    supplierSku: string | null
    unitCost: number
  }>
  purchaseOrders: Array<{
    id: string
    number: string
    supplier: string
    createdByName: string | null
    status: string
    createdAt: string
    items: Array<{
      id: string
      variant: string
      variantId: string
      ordered: number
      received: number
      unitCost: number
    }>
  }>
  receipts: Array<{
    id: string
    number: string
    po: string | null
    quantity: number
    receivedAt: string
  }>
  users: Array<{
    id: string
    name: string
    email: string
    role: string
    status: string
  }>
}

async function getSupplyChain(): Promise<{
  suppliers: SupplyRow['suppliers']
  supplierProducts: SupplyRow['supplierProducts']
  couriers: SupplyRow['couriers']
  plans: SupplyRow['plans']
  purchaseOrders: Array<{
    id: string
    number: string
    supplier: string
    createdByName: string | null
    status: string
    createdAt: string
    baseCost: number
    items: Array<{
      id: string
      purchaseOrderId: string
      variant: string
      variantId: string
      ordered: number
      received: number
      outstanding: number
      unitCost: number
      estimatedLandedUnitCost: number
    }>
  }>
  receipts: SupplyRow['receipts']
  users: Array<SupplyRow['users'][number] & { locations: string[] }>
  warehouses: Array<{
    id: string
    code: string
    name: string
    address: string | null
    contactPerson: string | null
    contactPhone: string | null
    isDefault: boolean
    active: boolean
  }>
  locationInventory: Array<{
    warehouseId: string
    warehouse: string
    warehouseCode: string
    variantId: string
    product: string
    sku: string
    size: string
    color: string
    onHand: number
    reserved: number
    available: number
    reorderPoint: number
    safetyStock: number
  }>
  transfers: Array<{
    id: string
    number: string
    sourceWarehouseId: string
    destinationWarehouseId: string
    source: string
    destination: string
    itemCount: number
    totalUnits: number
    items: Array<{
      variantId: string
      sku: string
      product: string
      size: string
      color: string
      quantity: number
    }>
    shippedAt: string | null
    receivedAt: string | null
    createdAt: string
    notes: string | null
    status: string
    trackingStatus: string | null
  }>
  materials: Array<{
    id: string
    code: string
    name: string
    type: string
    unit: string
    onHand: number
    reserved: number
    available: number
    reorderPoint: number
    safetyStock: number
    active: boolean
  }>
  workOrders: Array<{
    id: string
    number: string
    productId: string | null
    product: string
    variantId: string | null
    sku: string | null
    warehouseId: string
    warehouse: string
    quantity: number
    status: string
    dueDate: string | null
    notes: string | null
    createdAt: string
    materials: Array<{
      materialId: string
      material: string
      unit: string
      required: number
      consumed: number
    }>
  }>
  integrations: Array<{
    id: string
    provider: string
    name: string
    category: string
    status: string
    mode: string
    result: string
    lastSyncAt: string | null
  }>
  channelMappings: Array<{
    id: string
    provider: string
    variantId: string
    sku: string
    product: string
    externalProductId: string
    externalSku: string
  }>
  emailOutbox: Array<{
    id: string
    toEmail: string
    subject: string
    template: string
    status: string
    error: string | null
    createdAt: string
    sentAt: string | null
  }>
  webhookEvents: Array<{
    id: string
    provider: string
    eventType: string
    status: string
    signatureValid: boolean
    error: string | null
    receivedAt: string
    payload: unknown
  }>
}> {
  const rows = await sql`
    with po_list as (
      select
        po.purchase_order_id,
        po.po_number,
        s.supplier_name,
        creator.name as created_by_name,
        po.order_date,
        po.status
      from public.purchase_orders po
      left join public.suppliers s on s.supplier_id = po.supplier_id
      left join public.users creator on creator.user_id = po.created_by
      order by po.order_date desc, po.purchase_order_id desc
      limit 100
    ),
    po_item_rows as (
      select
        poi.purchase_order_id,
        poi.po_item_id,
        poi.variant_id,
        poi.quantity_ordered,
        poi.unit_cost,
        v.sku,
        coalesce((
          select sum(r.quantity_received)
          from public.po_receipts r
          where r.po_item_id = poi.po_item_id and r.status = 'Accepted'
        ), 0) as received
      from public.purchase_order_items poi
      join public.product_variants v on v.variant_id = poi.variant_id
      where poi.purchase_order_id in (select purchase_order_id from po_list)
    )
    select
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', s.supplier_id,
          'name', s.supplier_name,
          'contact', s.contact_person,
          'phone', s.contact_details,
          'leadTime', s.lead_time_days,
          'status', s.status,
          'province', s.province,
          'city', s.city
        ) as obj
        from public.suppliers s
        order by s.supplier_name
        limit 100
      ) x) as suppliers,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', c.courier_id,
          'name', c.courier_name,
          'code', c.courier_code,
          'prefix', c.tracking_prefix,
          'contact', c.contact,
          'active', c.active,
          'isDefault', c.is_default
        ) as obj
        from public.couriers c
        order by c.is_default desc, c.courier_name
      ) x) as couriers,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', pl.plan_id,
          'name', pl.plan_name,
          'periodStart', pl.period_start,
          'periodEnd', pl.period_end,
          'status', pl.status,
          'notes', pl.notes,
          'createdAt', pl.created_at,
          'items', coalesce((
            select json_agg(json_build_object(
              'variantId', pi.variant_id,
              'sku', v.sku,
              'product', p.product_name,
              'plannedQuantity', pi.planned_quantity,
              'reason', pi.reason
            ))
            from public.plan_items pi
            join public.product_variants v on v.variant_id = pi.variant_id
            join public.products p on p.product_id = v.product_id
            where pi.plan_id = pl.plan_id
          ), '[]'::json)
        ) as obj
        from public.plans pl
        order by pl.created_at desc, pl.plan_id desc
        limit 50
      ) x) as plans,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', sp.supplier_product_id,
          'supplierId', sp.supplier_id,
          'isExclusive', p.supplier_id = sp.supplier_id,
          'variantId', v.variant_id,
          'productId', p.product_id,
          'product', p.product_name,
          'category', coalesce(c.category_name, 'Uncategorized'),
          'sku', v.sku,
          'size', v.size,
          'color', v.color,
          'supplierSku', sp.supplier_sku,
          'unitCost', sp.unit_cost
        ) as obj
        from public.supplier_products sp
        join public.product_variants v on v.variant_id = sp.variant_id
        join public.products p on p.product_id = v.product_id
        left join public.categories c on c.category_id = p.category_id
        order by sp.supplier_id, p.product_name, v.sku
      ) x) as "supplierProducts",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', po.purchase_order_id,
          'number', po.po_number,
          'supplier', coalesce(po.supplier_name, 'Unknown supplier'),
          'createdByName', po.created_by_name,
          'status', po.status,
          'createdAt', po.order_date,
          'items', coalesce((
            select json_agg(json_build_object(
              'id', i.po_item_id,
              'variant', i.sku,
              'variantId', i.variant_id,
              'ordered', i.quantity_ordered,
              'received', i.received,
              'unitCost', i.unit_cost
            ) order by i.po_item_id)
            from po_item_rows i
            where i.purchase_order_id = po.purchase_order_id
          ), '[]'::json)
        ) as obj
        from po_list po
      ) x) as "purchaseOrders",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', r.receipt_id,
          'po', po.po_number,
          'quantity', r.quantity_received,
          'receivedAt', r.received_date
        ) as obj
        from public.po_receipts r
        join public.purchase_order_items poi on poi.po_item_id = r.po_item_id
        join public.purchase_orders po on po.purchase_order_id = poi.purchase_order_id
        order by r.received_date desc, r.receipt_id desc
        limit 100
      ) x) as receipts,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', u.user_id,
          'name', u.name,
          'email', u.email,
          'role', u.role,
          'status', u.status
        ) as obj
        from public.users u
        order by u.name
        limit 100
      ) x) as users,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', w.warehouse_id,
          'code', w.warehouse_code,
          'name', w.warehouse_name,
          'address', w.address,
          'contactPerson', w.contact_person,
          'contactPhone', w.contact_phone,
          'isDefault', w.is_default,
          'active', w.active
        ) as obj
        from public.warehouses w
        order by w.is_default desc, w.warehouse_name
      ) x) as warehouses,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'warehouseId', w.warehouse_id,
          'warehouse', w.warehouse_name,
          'warehouseCode', w.warehouse_code,
          'variantId', v.variant_id,
          'product', p.product_name,
          'sku', v.sku,
          'size', v.size,
          'color', v.color,
          'onHand', coalesce(i.quantity_on_hand, 0),
          'reserved', coalesce((
            select sum(oi.quantity)
            from public.customer_order_items oi
            join public.customer_orders o on o.order_id = oi.order_id
            where oi.variant_id = v.variant_id
              and o.warehouse_id = w.warehouse_id
              and o.status in ('pending_review', 'accepted', 'preparing')
          ), 0),
          'reorderPoint', coalesce(i.reorder_point, 0),
          'safetyStock', coalesce(i.safety_stock, 0)
        ) as obj
        from public.warehouses w
        cross join public.product_variants v
        join public.products p on p.product_id = v.product_id
        left join public.inventory i
          on i.variant_id = v.variant_id and i.warehouse_id = w.warehouse_id
        where w.active = true and v.active = true
        order by w.is_default desc, w.warehouse_name, p.product_name, v.sku
        limit 500
      ) x) as "locationInventory",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', t.transfer_id,
          'number', t.transfer_number,
          'sourceWarehouseId', t.source_warehouse_id,
          'destinationWarehouseId', t.destination_warehouse_id,
          'source', sw.warehouse_name,
          'destination', dw.warehouse_name,
          'itemCount', coalesce((
            select count(*) from public.warehouse_transfer_items ti
            where ti.transfer_id = t.transfer_id
          ), 0),
          'totalUnits', coalesce((
            select sum(ti.quantity) from public.warehouse_transfer_items ti
            where ti.transfer_id = t.transfer_id
          ), 0),
          'items', coalesce((
            select json_agg(json_build_object(
              'variantId', v.variant_id,
              'sku', v.sku,
              'product', p.product_name,
              'size', v.size,
              'color', v.color,
              'quantity', ti.quantity
            ))
            from public.warehouse_transfer_items ti
            join public.product_variants v on v.variant_id = ti.variant_id
            join public.products p on p.product_id = v.product_id
            where ti.transfer_id = t.transfer_id
          ), '[]'::json),
          'shippedAt', t.shipped_at,
          'receivedAt', t.received_at,
          'createdAt', t.created_at,
          'notes', t.notes,
          'status', replace(t.status, '_', '-'),
          'trackingStatus', t.tracking_status
        ) as obj
        from public.warehouse_transfers t
        join public.warehouses sw on sw.warehouse_id = t.source_warehouse_id
        join public.warehouses dw on dw.warehouse_id = t.destination_warehouse_id
        order by t.created_at desc, t.transfer_id desc
        limit 100
      ) x) as transfers,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', m.material_id,
          'code', m.material_code,
          'name', m.material_name,
          'type', m.material_type,
          'unit', m.unit,
          'onHand', m.quantity_on_hand,
          'reserved', coalesce((
            select sum(wm.quantity_required - wm.quantity_consumed)
            from public.work_order_materials wm
            join public.work_orders wo on wo.work_order_id = wm.work_order_id
            where wm.material_id = m.material_id
              and wo.status in ('draft', 'released', 'in_progress')
          ), 0),
          'reorderPoint', m.reorder_point,
          'safetyStock', m.safety_stock,
          'active', m.active
        ) as obj
        from public.materials m
        order by m.material_name
        limit 200
      ) x) as materials,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', wo.work_order_id,
          'number', wo.work_order_number,
          'productId', wo.product_id,
          'product', coalesce(p.product_name, 'Unassigned product'),
          'variantId', wo.variant_id,
          'sku', v.sku,
          'warehouseId', wo.warehouse_id,
          'warehouse', w.warehouse_name,
          'quantity', wo.quantity,
          'status', replace(wo.status, '_', '-'),
          'dueDate', wo.due_date,
          'notes', wo.notes,
          'createdAt', wo.created_at,
          'materials', coalesce((
            select json_agg(json_build_object(
              'materialId', wm.material_id,
              'material', m.material_name,
              'unit', m.unit,
              'required', wm.quantity_required,
              'consumed', wm.quantity_consumed
            ) order by wm.work_order_material_id)
            from public.work_order_materials wm
            join public.materials m on m.material_id = wm.material_id
            where wm.work_order_id = wo.work_order_id
          ), '[]'::json)
        ) as obj
        from public.work_orders wo
        join public.warehouses w on w.warehouse_id = wo.warehouse_id
        left join public.products p on p.product_id = wo.product_id
        left join public.product_variants v on v.variant_id = wo.variant_id
        order by wo.created_at desc, wo.work_order_id desc
        limit 100
      ) x) as "workOrders",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', ic.connection_id,
          'provider', ic.provider,
          'name', ic.display_name,
          'category', case ic.provider
            when 'tiktok-shop' then 'Sales channel'
            when 'payment' then 'Payments'
            when 'courier' then 'Shipping'
            else 'Integration'
          end,
          'status', ic.status,
          'mode', ic.mode,
          'result', case
            when ic.status = 'connected' and ic.mode = 'live' then 'Live mode unavailable; reconnect in simulated mode'
            when ic.status = 'connected' then 'Simulated adapter active'
            else 'Not connected'
          end,
          'lastSyncAt', ic.last_sync_at
        ) as obj
        from public.integration_connections ic
        order by ic.connection_id
      ) x) as integrations,
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', cm.mapping_id,
          'provider', cm.provider,
          'variantId', cm.variant_id,
          'sku', v.sku,
          'product', p.product_name,
          'externalProductId', cm.external_product_id,
          'externalSku', cm.external_sku
        ) as obj
        from public.channel_product_mappings cm
        join public.product_variants v on v.variant_id = cm.variant_id
        join public.products p on p.product_id = v.product_id
        order by p.product_name, v.sku
        limit 200
      ) x) as "channelMappings",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', e.email_id,
          'toEmail', e.to_email,
          'subject', e.subject,
          'template', e.template,
          'status', e.status,
          'error', e.error,
          'createdAt', e.created_at,
          'sentAt', e.sent_at
        ) as obj
        from public.email_outbox e
        order by e.created_at desc, e.email_id desc
        limit 50
      ) x) as "emailOutbox",
      (select coalesce(json_agg(x.obj), '[]'::json) from (
        select json_build_object(
          'id', ev.event_id,
          'provider', ev.provider,
          'eventType', ev.event_type,
          'status', ev.status,
          'signatureValid', ev.signature_valid,
          'error', ev.error,
          'receivedAt', ev.created_at,
          'payload', ev.payload
        ) as obj
        from public.integration_webhook_events ev
        order by ev.created_at desc, ev.event_id desc
        limit 50
      ) x) as "webhookEvents"
  `
  const row = rows[0] as Awaited<ReturnType<typeof getSupplyChain>> | undefined
  return {
    suppliers: (row?.suppliers ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
      contact: item.contact,
      phone: item.phone,
      leadTime: toNumber(item.leadTime),
      status: item.status,
      province: (item.province as string | null) ?? null,
      city: (item.city as string | null) ?? null,
    })),
    couriers: (row?.couriers ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
      code: item.code,
      prefix: item.prefix,
      contact: (item.contact as string | null) ?? null,
      active: Boolean(item.active),
      isDefault: Boolean(item.isDefault),
    })),
    plans: (row?.plans ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
      periodStart: (item.periodStart as string | null) ?? null,
      periodEnd: (item.periodEnd as string | null) ?? null,
      status: item.status,
      notes: (item.notes as string | null) ?? null,
      createdAt: toISO(item.createdAt) ?? new Date().toISOString(),
      items: ((item.items ?? []) as Array<Record<string, unknown>>).map((line) => ({
        variantId: String(line.variantId),
        sku: String(line.sku ?? ''),
        product: String(line.product ?? ''),
        plannedQuantity: toNumber(line.plannedQuantity),
        reason: (line.reason as string | null) ?? null,
      })),
    })),
    supplierProducts: (row?.supplierProducts ?? []).map((item) => ({
      id: String(item.id),
      supplierId: String(item.supplierId),
      isExclusive: Boolean(item.isExclusive),
      variantId: String(item.variantId),
      productId: String(item.productId),
      product: item.product,
      category: item.category,
      sku: item.sku,
      size: item.size,
      color: item.color,
      supplierSku: item.supplierSku ?? null,
      unitCost: toNumber(item.unitCost),
    })),
    purchaseOrders: (row?.purchaseOrders ?? []).map((item) => {
      const items = (item.items ?? []).map((line) => ({
        id: String(line.id),
        purchaseOrderId: String(item.id),
        variant: line.variant,
        variantId: String(line.variantId),
        ordered: toNumber(line.ordered),
        received: toNumber(line.received),
        outstanding: Math.max(0, toNumber(line.ordered) - toNumber(line.received)),
        unitCost: toNumber(line.unitCost),
        estimatedLandedUnitCost: toNumber(line.unitCost),
      }))
      const baseCost = items.reduce((sum, line) => sum + line.ordered * line.unitCost, 0)
      return {
        id: String(item.id),
        number: item.number,
        supplier: item.supplier,
        createdByName: item.createdByName ?? null,
        status: poStatusMap[item.status] ?? (item.status ?? '').toLowerCase(),
        expectedAt: null,
        createdAt: toISO(item.createdAt) ?? new Date().toISOString(),
        baseCost,
        additionalCost: 0,
        landedConfirmed: false,
        items,
      }
    }),
    receipts: (row?.receipts ?? []).map((item) => ({
      id: String(item.id),
      number: `RCPT-${String(item.id).padStart(4, '0')}`,
      po: item.po ?? 'G��',
      quantity: toNumber(item.quantity),
      receivedAt: toISO(item.receivedAt) ?? new Date().toISOString(),
    })),
    users: (row?.users ?? []).map((item) => ({
      id: String(item.id),
      name: item.name,
      email: item.email,
      role: item.role,
      status: item.status,
      locations: [],
    })),
    warehouses: (row?.warehouses ?? []).map((item) => ({
      id: String(item.id),
      code: item.code,
      name: item.name,
      address: item.address ?? null,
      contactPerson: item.contactPerson ?? null,
      contactPhone: item.contactPhone ?? null,
      isDefault: Boolean(item.isDefault),
      active: Boolean(item.active),
    })),
    locationInventory: (row?.locationInventory ?? []).map((item) => {
      const onHand = toNumber(item.onHand)
      const reserved = toNumber(item.reserved)
      return {
        warehouseId: String(item.warehouseId),
        warehouse: item.warehouse,
        warehouseCode: item.warehouseCode,
        variantId: String(item.variantId),
        product: item.product,
        sku: item.sku,
        size: item.size,
        color: item.color,
        onHand,
        reserved,
        available: Math.max(0, onHand - reserved),
        reorderPoint: toNumber(item.reorderPoint),
        safetyStock: toNumber(item.safetyStock),
      }
    }),
    transfers: (row?.transfers ?? []).map((item) => ({
      id: String(item.id),
      number: item.number,
      sourceWarehouseId: String(item.sourceWarehouseId),
      destinationWarehouseId: String(item.destinationWarehouseId),
      source: item.source,
      destination: item.destination,
      itemCount: toNumber(item.itemCount),
      totalUnits: toNumber(item.totalUnits),
      items: ((item.items ?? []) as Array<Record<string, unknown>>).map((line) => ({
        variantId: String(line.variantId),
        sku: String(line.sku ?? ''),
        product: String(line.product ?? ''),
        size: String(line.size ?? ''),
        color: String(line.color ?? ''),
        quantity: toNumber(line.quantity),
      })),
      shippedAt: toISO(item.shippedAt),
      receivedAt: toISO(item.receivedAt),
      createdAt: toISO(item.createdAt) ?? new Date().toISOString(),
      notes: item.notes ?? null,
      status: item.status,
      trackingStatus: (item.trackingStatus as string | null) ?? null,
    })),
    materials: (row?.materials ?? []).map((item) => {
      const onHand = toNumber(item.onHand)
      const reserved = toNumber(item.reserved)
      return {
        id: String(item.id),
        code: item.code,
        name: item.name,
        type: item.type,
        unit: item.unit,
        onHand,
        reserved,
        available: Math.max(0, onHand - reserved),
        reorderPoint: toNumber(item.reorderPoint),
        safetyStock: toNumber(item.safetyStock),
        active: Boolean(item.active),
      }
    }),
    workOrders: (row?.workOrders ?? []).map((item) => ({
      id: String(item.id),
      number: item.number,
      productId: item.productId == null ? null : String(item.productId),
      product: item.product,
      variantId: item.variantId == null ? null : String(item.variantId),
      sku: item.sku ?? null,
      warehouseId: String(item.warehouseId),
      warehouse: item.warehouse,
      quantity: toNumber(item.quantity),
      status: item.status,
      dueDate: item.dueDate ? String(item.dueDate).slice(0, 10) : null,
      notes: item.notes ?? null,
      createdAt: toISO(item.createdAt) ?? new Date().toISOString(),
      materials: (item.materials ?? []).map((line) => ({
        materialId: String(line.materialId),
        material: line.material,
        unit: line.unit,
        required: toNumber(line.required),
        consumed: toNumber(line.consumed),
      })),
    })),
    integrations: (row?.integrations ?? []).map((item) => ({
      id: String(item.id),
      provider: item.provider,
      name: item.name,
      category: item.category,
      status: item.status,
      mode: item.mode,
      result: item.result,
      lastSyncAt: toISO(item.lastSyncAt),
    })),
    channelMappings: (row?.channelMappings ?? []).map((item) => ({
      id: String(item.id),
      provider: item.provider,
      variantId: String(item.variantId),
      sku: item.sku,
      product: item.product,
      externalProductId: item.externalProductId,
      externalSku: item.externalSku,
    })),
    emailOutbox: (row?.emailOutbox ?? []).map((item) => ({
      id: String(item.id),
      toEmail: item.toEmail,
      subject: item.subject,
      template: item.template,
      status: item.status,
      error: item.error ?? null,
      createdAt: toISO(item.createdAt) ?? new Date().toISOString(),
      sentAt: toISO(item.sentAt),
    })),
    webhookEvents: (row?.webhookEvents ?? []).map((item) => ({
      id: String(item.id),
      provider: item.provider,
      eventType: item.eventType,
      status: item.status,
      signatureValid: Boolean(item.signatureValid),
      error: item.error ?? null,
      receivedAt: toISO(item.receivedAt) ?? new Date().toISOString(),
      payload: item.payload ?? null,
    })),
  }
}
