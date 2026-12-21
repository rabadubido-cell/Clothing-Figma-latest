import 'server-only'
import { getPayloadClient } from '@/lib/payload'

type AppUser = NonNullable<
  Awaited<ReturnType<typeof import('@/backend/auth/session').getCurrentUser>>
>

const relation = (value: unknown) =>
  value && typeof value === 'object' && 'id' in value ? value : null

const relationID = (value: unknown) => {
  const doc = relation(value)
  return doc ? String(doc.id) : typeof value === 'string' ? value : ''
}

const relationName = (value: unknown, fallback = '—') => {
  const doc = relation(value)
  if (!doc) return fallback
  const values = doc as Record<string, unknown>
  for (const key of ['name', 'sku', 'poNumber', 'workOrderNumber', 'transferNumber']) {
    if (key in values && typeof values[key] === 'string') return values[key]
  }
  return fallback
}

const mediaImage = (value: unknown) => {
  const media = relation(value) as {
    alt?: unknown
    height?: unknown
    id?: unknown
    url?: unknown
    width?: unknown
  } | null
  if (!media || typeof media.url !== 'string' || !media.url) return null
  return {
    id: String(media.id),
    url: media.url,
    alt: typeof media.alt === 'string' && media.alt ? media.alt : 'Product image',
    width: typeof media.width === 'number' ? media.width : null,
    height: typeof media.height === 'number' ? media.height : null,
  }
}

export async function getOperationsData(user: AppUser) {
  const payload = await getPayloadClient()
  const common = {
    overrideAccess: false as const,
    user,
    limit: 100,
    pagination: false as const,
  }
  const [
    categories,
    products,
    variants,
    transactions,
    sales,
    saleItems,
    suppliers,
    purchaseOrders,
    purchaseOrderItems,
    receipts,
    users,
    locations,
    locationInventory,
    stockTransfers,
    materials,
    workOrders,
    integrations,
  ] = await Promise.all([
    payload.find({ collection: 'categories', ...common, depth: 0, sort: 'name' }),
    payload.find({ collection: 'products', ...common, depth: 2 }),
    payload.find({ collection: 'variants', ...common, depth: 2 }),
    payload.find({
      collection: 'inventory-transactions',
      ...common,
      depth: 2,
      sort: '-createdAt',
    }),
    payload.find({ collection: 'sales', ...common, depth: 1, sort: '-soldAt' }),
    payload.find({ collection: 'sale-items', ...common, depth: 2 }),
    payload.find({ collection: 'suppliers', ...common, depth: 0 }),
    payload.find({ collection: 'purchase-orders', ...common, depth: 2, sort: '-createdAt' }),
    payload.find({ collection: 'purchase-order-items', ...common, depth: 2 }),
    payload.find({ collection: 'receipts', ...common, depth: 2, sort: '-receivedAt' }),
    payload.find({ collection: 'users', ...common, depth: 1 }),
    payload.find({ collection: 'locations', ...common, depth: 0, sort: 'name' }),
    payload.find({ collection: 'location-inventory', ...common, depth: 2 }),
    payload.find({ collection: 'stock-transfers', ...common, depth: 2, sort: '-createdAt' }),
    payload.find({ collection: 'materials', ...common, depth: 1, sort: 'name' }),
    payload.find({ collection: 'work-orders', ...common, depth: 2, sort: 'expectedCompletion' }),
    payload.find({ collection: 'integrations', ...common, depth: 0, sort: 'name' }),
  ])

  const productRows = products.docs.map((product) => ({
    id: String(product.id),
    name: product.name,
    category: relationName(product.category),
    styleCode: product.styleCode ?? `STYLE-${String(product.id).slice(0, 4).toUpperCase()}`,
    season: product.season ?? 'Core',
    status: product.active === false ? 'Archived' : 'Active',
    supplier: relationName(product.primarySupplier, 'Multiple suppliers'),
    description: product.description ?? '',
    images: (product.images ?? []).map(mediaImage).filter((image) => image !== null),
  }))

  const variantRows = variants.docs.map((variant) => {
    const productID = relationID(variant.product)
    const product = productRows.find((item) => item.id === productID)
    const reserved = variant.reservedQuantity ?? 0
    const inbound = variant.inboundQuantity ?? 0
    return {
      id: String(variant.id),
      productId: productID,
      sku: variant.sku,
      barcode: variant.barcode ?? `890${String(variant.id).replaceAll('-', '').slice(0, 9)}`,
      product: relationName(variant.product),
      styleCode: product?.styleCode ?? 'STYLE',
      season: product?.season ?? 'Core',
      size: variant.size,
      color: variant.color,
      stock: variant.quantityOnHand,
      reserved,
      available: Math.max(0, variant.quantityOnHand - reserved),
      inbound,
      reorderPoint: variant.reorderPoint,
      safetyStock: variant.safetyStock,
      price: variant.price,
      cost: variant.cost,
      movement:
        variant.quantityOnHand <= variant.reorderPoint
          ? 'Fast-moving'
          : variant.quantityOnHand > variant.reorderPoint * 3
            ? 'Slow-moving'
            : 'Normal',
    }
  })

  const poItems = purchaseOrderItems.docs.map((item) => ({
    id: String(item.id),
    purchaseOrderId: relationID(item.purchaseOrder),
    variant: relationName(item.variant),
    variantId: relationID(item.variant),
    ordered: item.quantityOrdered,
    received: item.quantityReceived,
    outstanding: item.quantityOrdered - item.quantityReceived,
    unitCost: item.unitCost,
    estimatedLandedUnitCost: item.estimatedLandedUnitCost ?? item.unitCost,
  }))

  return {
    categories: categories.docs.map((category) => ({
      id: String(category.id),
      name: category.name,
    })),
    products: productRows,
    variants: variantRows,
    transactions: transactions.docs.map((item) => ({
      id: String(item.id),
      date: item.createdAt,
      sku: relationName(item.variant),
      type: item.type,
      quantity: item.quantity,
      balance: item.balanceAfter,
      reference: item.reference,
      reason: item.reason ?? '',
      location: relationName(item.location, 'Manila Main Warehouse'),
      destination: relationName(item.destinationLocation, ''),
    })),
    sales: sales.docs.map((sale) => {
      const items = saleItems.docs.filter((line) => relationID(line.sale) === String(sale.id))
      return {
        id: String(sale.id),
        reference: sale.orderReference,
        channel: sale.channel,
        date: sale.soldAt,
        status: sale.status,
        itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
        total: items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
        syncStatus: sale.channel === 'Website' ? 'Synced (Demo)' : 'Review (Demo)',
      }
    }),
    suppliers: suppliers.docs.map((supplier) => ({
      id: String(supplier.id),
      name: supplier.name,
      contact: supplier.contactName,
      email: supplier.email,
      phone: supplier.phone ?? '—',
      leadTime: supplier.leadTimeDays,
      moq: supplier.minimumOrderQuantity ?? 24,
    })),
    purchaseOrders: purchaseOrders.docs.map((po) => {
      const items = poItems.filter((item) => item.purchaseOrderId === String(po.id))
      const baseCost = items.reduce((sum, item) => sum + item.ordered * item.unitCost, 0)
      const landed = po.landedCosts
      const additional =
        (landed?.shipping ?? 0) +
        (landed?.tariffs ?? 0) +
        (landed?.customs ?? 0) +
        (landed?.handling ?? 0)
      return {
        id: String(po.id),
        number: po.poNumber,
        supplier: relationName(po.supplier),
        status: po.status,
        expectedAt: po.expectedAt ?? null,
        createdAt: po.createdAt,
        baseCost,
        additionalCost: additional || Math.round(baseCost * 0.14),
        landedConfirmed: landed?.confirmed ?? false,
        items,
      }
    }),
    receipts: receipts.docs.map((receipt) => ({
      id: String(receipt.id),
      number: receipt.receiptNumber,
      po: relationName(receipt.purchaseOrder),
      quantity: receipt.quantityReceived,
      receivedAt: receipt.receivedAt,
    })),
    users: users.docs.map((staff) => ({
      id: String(staff.id),
      name: staff.name,
      email: staff.email,
      role: staff.role,
      status: staff.status,
      locations: Array.isArray(staff.locationAccess)
        ? staff.locationAccess.map((location) => relationName(location)).filter(Boolean)
        : [],
    })),
    locations: locations.docs.map((location) => ({
      id: String(location.id),
      code: location.code,
      name: location.name,
      type: location.type,
      address: location.address ?? 'Address not set',
      contact: location.contactName ?? 'No contact assigned',
      status: location.status,
    })),
    locationInventory: locationInventory.docs.map((balance) => ({
      id: String(balance.id),
      variantId: relationID(balance.variant),
      sku: relationName(balance.variant),
      locationId: relationID(balance.location),
      location: relationName(balance.location),
      onHand: balance.onHand,
      reserved: balance.reserved,
      available: Math.max(0, balance.onHand - balance.reserved),
      inbound: balance.inbound,
      reorderPoint: balance.reorderPoint ?? 0,
    })),
    transfers: stockTransfers.docs.map((transfer) => ({
      id: String(transfer.id),
      number: transfer.transferNumber,
      source: relationName(transfer.source),
      destination: relationName(transfer.destination),
      status: transfer.status,
      itemCount: transfer.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0,
      shippedAt: transfer.shippedAt ?? null,
      receivedAt: transfer.receivedAt ?? null,
    })),
    materials: materials.docs.map((material) => ({
      id: String(material.id),
      code: material.code,
      name: material.name,
      type: material.type,
      unit: material.unitOfMeasure,
      onHand: material.onHand,
      reserved: material.reserved,
      available: Math.max(0, material.onHand - material.reserved),
      reorderPoint: material.reorderPoint,
      supplier: relationName(material.supplier),
    })),
    workOrders: workOrders.docs.map((workOrder) => ({
      id: String(workOrder.id),
      number: workOrder.workOrderNumber,
      product: relationName(workOrder.product),
      location: relationName(workOrder.location),
      quantity: workOrder.quantity,
      stage: workOrder.stage,
      expectedCompletion: workOrder.expectedCompletion,
      allocations:
        workOrder.materialAllocations?.map((allocation) => ({
          material: relationName(allocation.material),
          required: allocation.requiredQuantity,
          allocated: allocation.allocatedQuantity,
        })) ?? [],
    })),
    integrations: integrations.docs.map((integration) => ({
      id: String(integration.id),
      name: integration.name,
      category: integration.category,
      status: integration.status,
      lastSync: integration.lastDemoSyncAt ?? null,
      result: integration.lastDemoResult ?? 'No demo activity',
      error: integration.demoError ?? '',
      prototypeOnly: integration.prototypeOnly,
    })),
  }
}

export type OperationsData = Awaited<ReturnType<typeof getOperationsData>>
