import { beforeEach, describe, expect, it, vi } from 'vitest'

const { begin, getCurrentUser } = vi.hoisted(() => ({
  begin: vi.fn(),
  getCurrentUser: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  sql: Object.assign(vi.fn(), { begin }),
}))

vi.mock('@/backend/auth/session', () => ({ getCurrentUser }))
vi.mock('@/lib/supabase', () => ({ createSupabaseAdminClient: vi.fn() }))

import { handleOperation } from './handle-operation'

const manager = {
  id: 'staff-1',
  authId: 'auth-1',
  name: 'Test Manager',
  email: 'manager@example.test',
  role: 'manager',
  status: 'active',
}

function setupTransaction(resultFor: (query: string) => unknown[]) {
  const statements: string[] = []
  const bindings: unknown[][] = []
  const tx = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim()
    statements.push(query)
    bindings.push(values)
    return resultFor(query)
  })

  begin.mockImplementation(async (callback: (transaction: never) => Promise<unknown>) =>
    callback(tx as never),
  )

  return { bindings, statements, tx }
}

function request(action: string, values: Record<string, unknown>) {
  return new Request('http://localhost/api/app/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...values }),
  })
}

describe('catalog operations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentUser.mockResolvedValue(manager)
  })

  it('updates only product metadata and rejects duplicate names', async () => {
    const { statements, tx } = setupTransaction((query) => {
      if (query.includes('from public.categories')) return [{}]
      if (query.includes('lower(product_name)')) return []
      if (query.startsWith('update public.products')) return [{ product_id: 7 }]
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('update-product', {
        productId: '7',
        name: 'Linen Button-Down',
        categoryId: '2',
        description: 'Updated fabric notes',
        audience: 'women',
        stock: 999,
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({
      ok: true,
      result: { id: '7', name: 'Linen Button-Down' },
    })
    const updateQuery = statements.find((query) => query.startsWith('update public.products'))
    expect(updateQuery).toContain('category_id')
    expect(updateQuery).toContain('description')
    expect(updateQuery).toContain('audience')
    expect(updateQuery).not.toContain('inventory')
    expect(tx).toHaveBeenCalledTimes(3)
  })

  it('creates a product with validated category metadata', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.includes('from public.categories')) return [{}]
      if (query.includes('lower(product_name)')) return []
      if (query.startsWith('insert into public.products')) return [{ product_id: 8 }]
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-product', {
        name: 'Linen Button-Down',
        categoryId: '2',
        description: 'Soft cotton linen',
        audience: '',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result).toEqual({ id: '8', name: 'Linen Button-Down' })
    expect(statements.some((query) => query.startsWith('insert into public.products'))).toBe(true)
  })

  it('creates a supplier-owned product and variants with supplier cost from variant cost', async () => {
    let variantId = 50
    const { bindings, statements } = setupTransaction((query) => {
      if (query.includes('from public.suppliers')) return [{ supplier_id: 12 }]
      if (query.startsWith('select 1 from public.categories')) return [{}]
      if (query.includes('lower(product_name)')) return []
      if (query.startsWith('insert into public.products')) return [{ product_id: 8 }]
      if (query.includes('join public.categories c')) return [{ category_name: 'Tops' }]
      if (query.startsWith('select size_id, size_system')) {
        return [{ size_id: 3, size_system: 'apparel_alpha' }]
      }
      if (query.startsWith('insert into public.product_sizes')) return [{ product_size_id: 9 }]
      if (query.startsWith('select ps.product_id')) {
        return [
          {
            product_id: 8,
            product_name: 'Linen Tee',
            size_name: 'M',
            supplier_id: 12,
          },
        ]
      }
      if (query.startsWith('insert into public.colors'))
        return [{ color_id: 12, color_name: 'Black' }]
      if (query.startsWith('select 1 from public.product_variants')) return []
      if (query.startsWith('insert into public.product_variants')) {
        variantId += 1
        return [{ variant_id: variantId }]
      }
      if (query.includes('where sku =')) return []
      if (query.startsWith('update public.product_variants set sku'))
        return [{ variant_id: variantId }]
      if (query.startsWith('update public.inventory set reorder_point')) return []
      if (query.startsWith('insert into public.supplier_products')) {
        return [{ supplier_product_id: 31 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-supplier-product', {
        supplierId: '12',
        name: 'Linen Tee',
        categoryId: '2',
        description: 'Soft cotton linen',
        audience: 'unisex',
        variants: [
          {
            sizeOptionId: '3',
            color: 'Black',
            price: 500,
            cost: 200,
            openingStock: 0,
            reorderPoint: 5,
            safetyStock: 3,
          },
        ],
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result).toMatchObject({
      id: '8',
      name: 'Linen Tee',
      variants: [{ id: '51', sku: 'TL-8-51-M-BLACK' }],
    })
    const productInsert = statements.findIndex((query) =>
      query.startsWith('insert into public.products'),
    )
    const supplierLink = statements.findIndex((query) =>
      query.startsWith('insert into public.supplier_products'),
    )
    expect(productInsert).toBeGreaterThan(-1)
    expect(bindings[productInsert]).toContain(12)
    expect(supplierLink).toBeGreaterThan(productInsert)
    expect(bindings[supplierLink]).toEqual([12, 51, 200])
  })

  it('rejects unsupported product audiences before changing the catalog', async () => {
    const { statements } = setupTransaction(() => [])

    const response = await handleOperation(
      request('create-product', {
        name: 'Test Style',
        categoryId: '2',
        audience: 'children',
      }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('Choose Women, Men, or Unisex')
    expect(statements).toHaveLength(0)
  })

  it('creates a size parent and stores only an explicit regional equivalent', async () => {
    let sizeId = 20
    const { statements } = setupTransaction((query) => {
      if (query.includes('from public.products p')) {
        return [{ product_name: 'Linen Tee', category_name: 'Tops' }]
      }
      if (query.startsWith('select 1 from public.product_sizes')) return []
      if (query.startsWith('insert into public.sizes')) {
        sizeId += 1
        return [{ size_id: sizeId, size_name: sizeId === 21 ? 'M' : '8' }]
      }
      if (query.startsWith('insert into public.product_sizes')) {
        return [{ product_size_id: 9 }]
      }
      if (query.startsWith('insert into public.product_size_equivalents')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-size', {
        productId: '7',
        sizeSystem: 'apparel_alpha',
        sizeName: 'm',
        equivalents: { apparel_us: '8' },
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '9',
      productId: '7',
      size: 'M',
      sizeSystem: 'apparel_alpha',
    })
    expect(
      statements.some((query) => query.includes('insert into public.product_size_equivalents')),
    ).toBe(true)
  })

  it('deletes only products without variants', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select product_name')) return [{ product_name: 'Linen Tee' }]
      if (query.includes('from public.product_variants')) return []
      if (query.startsWith('delete from public.products')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(request('delete-product', { productId: '8' }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result).toEqual({ id: '8', name: 'Linen Tee' })
    expect(statements.some((query) => query.startsWith('delete from public.products'))).toBe(true)
  })

  it('creates a color SKU under a size parent and generates its SKU', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.includes('from public.product_sizes ps')) {
        return [{ product_id: 7, product_name: 'Linen Tee', size_name: 'M', supplier_id: 12 }]
      }
      if (query.startsWith('insert into public.colors')) {
        return [{ color_id: 12, color_name: 'Black' }]
      }
      if (query.startsWith('select 1 from public.product_variants')) return []
      if (query.startsWith('insert into public.product_variants')) return [{ variant_id: 51 }]
      if (query.includes('where sku =')) return []
      if (query.startsWith('update public.product_variants set sku')) return [{ variant_id: 51 }]
      if (query.startsWith('update public.inventory set reorder_point')) return []
      if (query.startsWith('insert into public.inventory_transactions')) return []
      if (query.startsWith('insert into public.supplier_products')) {
        return [{ supplier_product_id: 31 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-variant', {
        productSizeId: '9',
        color: 'Black',
        price: 500,
        cost: 200,
        openingStock: 4,
        reorderPoint: 5,
        safetyStock: 3,
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result.sku).toBe('TL-7-51-M-BLACK')
    expect(
      statements.some((query) => query.startsWith('update public.product_variants set sku')),
    ).toBe(true)
    const supplierLink = statements.findIndex((query) =>
      query.startsWith('insert into public.supplier_products'),
    )
    expect(supplierLink).toBeGreaterThan(-1)
    expect(bindings[supplierLink]).toEqual([12, 51, 200])
    expect(statements.some((query) => query.startsWith('insert into public.inventory ('))).toBe(
      false,
    )
    const openingStock = statements.findIndex((query) =>
      query.startsWith('insert into public.inventory_transactions'),
    )
    expect(openingStock).toBeGreaterThan(-1)
    expect(bindings[openingStock]).toContain(4)

    const invalid = await handleOperation(
      request('create-variant', {
        productSizeId: '0',
        color: 'Black',
        price: 500,
        cost: 200,
        openingStock: 0,
        reorderPoint: 5,
        safetyStock: 3,
      }),
    )
    expect(invalid.status).toBe(400)
    expect((await invalid.json()).error).toContain('Choose a valid size')
  })

  it('creates several size and color variants in one database transaction', async () => {
    let variantId = 50
    let colorId = 11
    const { statements } = setupTransaction((query) => {
      if (query.includes('join public.categories c')) {
        return [{ category_name: 'Tops' }]
      }
      if (query.startsWith('select size_id, size_system')) {
        return [{ size_id: 3, size_system: 'apparel_alpha' }]
      }
      if (query.startsWith('insert into public.product_sizes')) {
        return [{ product_size_id: 9 }]
      }
      if (query.includes('from public.product_sizes ps')) {
        return [{ product_id: 7, product_name: 'Linen Tee', size_name: 'M' }]
      }
      if (query.startsWith('insert into public.colors')) {
        colorId += 1
        return [{ color_id: colorId, color_name: colorId === 12 ? 'Black' : 'White' }]
      }
      if (query.startsWith('select 1 from public.product_variants')) return []
      if (query.startsWith('insert into public.product_variants')) {
        variantId += 1
        return [{ variant_id: variantId }]
      }
      if (query.includes('where sku =')) return []
      if (query.startsWith('update public.product_variants set sku')) {
        return [{ variant_id: variantId }]
      }
      if (query.startsWith('update public.inventory set reorder_point')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-product-variants', {
        productId: '7',
        variants: [
          {
            sizeOptionId: '3',
            color: 'Black',
            price: 500,
            cost: 200,
            openingStock: 0,
            reorderPoint: 5,
            safetyStock: 3,
          },
          {
            sizeOptionId: '3',
            color: 'White',
            price: 500,
            cost: 200,
            openingStock: 0,
            reorderPoint: 5,
            safetyStock: 3,
          },
        ],
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result.variants).toHaveLength(2)
    expect(
      statements.filter((query) => query.startsWith('insert into public.product_variants')),
    ).toHaveLength(2)
  })

  it('writes a batch return after locking the sale line', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select sale_id, variant_id, quantity')) {
        return [{ sale_id: 4, variant_id: 8, quantity: 3 }]
      }
      if (query.startsWith('select order_reference, status')) {
        return [{ order_reference: 'SALE-4', status: 'Completed' }]
      }
      if (query.includes('sum(t.quantity)')) return [{ returned: 1 }]
      if (query.includes('from public.product_variants v')) {
        return [
          {
            variant_id: 8,
            product_id: 7,
            product_name: 'Linen Tee',
            sku: 'TL-7-8-M-BLACK',
            size: 'M',
            color: 'Black',
            stock: 5,
            reorder_point: 5,
            safety_stock: 3,
          },
        ]
      }
      if (query.startsWith('insert into public.inventory (variant_id, quantity_on_hand)')) return []
      if (query.startsWith('select quantity_on_hand')) return [{ quantity_on_hand: 5 }]
      if (query.startsWith('insert into public.inventory_transactions')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('return-sale-items', {
        items: [{ saleItemId: '24', quantity: 1 }],
      }),
    )
    const body = await response.json()
    const lineLock = statements.findIndex((query) => query.startsWith('select sale_id, variant_id'))
    const returnedTotal = statements.findIndex((query) => query.includes('sum(t.quantity)'))

    expect(response.status).toBe(200)
    expect(body.result.items[0]).toMatchObject({ returnedQuantity: 2, stock: 6 })
    expect(statements[lineLock]).toContain('for update')
    expect(lineLock).toBeLessThan(returnedTotal)
    expect(bindings[returnedTotal]).toEqual(['% :: SALE_ITEM:24'])
    expect(statements.some((query) => query.startsWith('update public.inventory'))).toBe(false)
  })

  it('does not claim a disconnected operation definitely rolled back', async () => {
    begin.mockRejectedValue(Object.assign(new Error('connection reset'), { code: 'ECONNRESET' }))

    const response = await handleOperation(
      request('create-product', {
        name: 'Linen Tee',
        categoryId: '2',
      }),
    )

    expect(response.status).toBe(503)
    expect((await response.json()).error).toContain('may have completed')
  })

  it('rejects receipt against an approved purchase order before inserting a receipt', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select po_item_id, purchase_order_id')) {
        return [
          {
            po_item_id: 24,
            purchase_order_id: 8,
            variant_id: 15,
            quantity_ordered: 10,
          },
        ]
      }
      if (query.startsWith('select status, po_number')) {
        return [{ status: 'Approved', po_number: 'PO-20260301-0042' }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('receive-purchase-order-item', { purchaseOrderItemId: '24', quantity: 2 }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('Mark the PO as ordered first')
    expect(statements.some((query) => query.startsWith('insert into public.po_receipts'))).toBe(
      false,
    )
  })

  it('moves an approved purchase order to ordered before receiving stock', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select purchase_order_id, status, po_number')) {
        return [{ purchase_order_id: 8, status: 'Approved', po_number: 'PO-20260301-0042' }]
      }
      if (query.startsWith('update public.purchase_orders')) return []
      if (query.startsWith('insert into public.operations_notifications')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('purchase-order-decision', { purchaseOrderId: '8', decision: 'order' }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result.status).toBe('Ordered')
    expect(statements.some((query) => query.startsWith('update public.purchase_orders'))).toBe(true)
  })

  it('only allows purchase orders for variants in the selected supplier catalog', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select status from public.suppliers')) return [{ status: 'Active' }]
      if (query.includes('from public.product_variants v')) {
        return [
          {
            variant_id: 15,
            product_id: 4,
            product_name: 'Linen Tee',
            sku: 'LIN-TEE-M-BLK',
            size: 'M',
            color: 'Black',
            stock: 5,
            reorder_point: 3,
            safety_stock: 2,
          },
        ]
      }
      if (query.startsWith('select supplier_id from public.products')) {
        return [{ supplier_id: null }]
      }
      if (query.startsWith('select 1 from public.supplier_products')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-purchase-order', {
        supplierId: '12',
        variantId: '15',
        quantity: 4,
        unitCost: 25,
      }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain("listed in this supplier's catalog")
    expect(statements.some((query) => query.startsWith('insert into public.purchase_orders'))).toBe(
      false,
    )
  })

  it('rejects purchase orders from suppliers other than a product owner', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select status from public.suppliers')) return [{ status: 'Active' }]
      if (query.includes('from public.product_variants v')) {
        return [
          {
            variant_id: 15,
            product_id: 4,
            product_name: 'Linen Tee',
            sku: 'LIN-TEE-M-BLK',
            size: 'M',
            color: 'Black',
            stock: 5,
            reorder_point: 3,
            safety_stock: 2,
          },
        ]
      }
      if (query.startsWith('select supplier_id from public.products')) {
        return [{ supplier_id: 13 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-purchase-order', {
        supplierId: '12',
        variantId: '15',
        quantity: 4,
        unitCost: 25,
      }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('assigned exclusively to another supplier')
    expect(statements.some((query) => query.startsWith('insert into public.purchase_orders'))).toBe(
      false,
    )
  })

  it('adds or updates a supplier product with its own SKU and cost', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select supplier_id')) return [{ supplier_id: 12 }]
      if (query.includes('from public.product_variants v')) {
        return [
          {
            variant_id: 15,
            product_id: 4,
            product_name: 'Linen Tee',
            sku: 'LIN-TEE-M-BLK',
            size: 'M',
            color: 'Black',
            stock: 5,
            reorder_point: 3,
            safety_stock: 2,
          },
        ]
      }
      if (query.startsWith('insert into public.supplier_products')) {
        return [{ supplier_product_id: 31 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('upsert-supplier-product', {
        supplierId: '12',
        variantId: '15',
        supplierSku: 'SUP-TEE-15',
        unitCost: 25,
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toMatchObject({
      id: '31',
      supplierId: '12',
      variantId: '15',
    })
    expect(statements[3]).toContain('on conflict (supplier_id, variant_id) do update')
  })

  it('removes a variant from a supplier catalog', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.includes('from public.product_variants v')) {
        return [
          {
            variant_id: 15,
            product_id: 4,
            product_name: 'Linen Tee',
            sku: 'LIN-TEE-M-BLK',
            size: 'M',
            color: 'Black',
            stock: 5,
            reorder_point: 3,
            safety_stock: 2,
          },
        ]
      }
      if (query.startsWith('select supplier_id from public.products')) {
        return [{ supplier_id: null }]
      }
      if (query.startsWith('delete from public.supplier_products')) {
        return [{ supplier_product_id: 31 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('delete-supplier-product', { supplierId: '12', variantId: '15' }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({ id: '31', supplierId: '12' })
    expect(statements[2]).toContain('where supplier_id = and variant_id =')
    expect(bindings[2]).toEqual([12, 15])
  })

  it('prevents removing the last variant from a supplier-owned product', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.includes('from public.product_variants v')) {
        return [
          {
            variant_id: 15,
            product_id: 4,
            product_name: 'Linen Tee',
            sku: 'LIN-TEE-M-BLK',
            size: 'M',
            color: 'Black',
            stock: 5,
            reorder_point: 3,
            safety_stock: 2,
          },
        ]
      }
      if (query.startsWith('select supplier_id from public.products')) {
        return [{ supplier_id: 12 }]
      }
      if (query.startsWith('select count(*)::integer')) return [{ count: 1 }]
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('delete-supplier-product', { supplierId: '12', variantId: '15' }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('At least one variant must remain')
    expect(
      statements.some((query) => query.startsWith('delete from public.supplier_products')),
    ).toBe(false)
  })

  it('rejects linking a supplier-owned product to a different supplier', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.includes('from public.suppliers')) return [{ supplier_id: 12 }]
      if (query.includes('from public.product_variants v')) {
        return [
          {
            variant_id: 15,
            product_id: 4,
            product_name: 'Linen Tee',
            sku: 'LIN-TEE-M-BLK',
            size: 'M',
            color: 'Black',
            stock: 5,
            reorder_point: 3,
            safety_stock: 2,
          },
        ]
      }
      if (query.startsWith('select supplier_id from public.products')) {
        return [{ supplier_id: 13 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('upsert-supplier-product', {
        supplierId: '12',
        variantId: '15',
        supplierSku: 'SUP-TEE-15',
        unitCost: 25,
      }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('assigned exclusively to another supplier')
    expect(
      statements.some((query) => query.startsWith('insert into public.supplier_products')),
    ).toBe(false)
  })

  it('adds database-backed suppliers with validated status and lead time', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.includes('lower(btrim(supplier_name))')) return []
      if (query.startsWith('insert into public.suppliers')) return [{ supplier_id: 12 }]
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-supplier', {
        name: 'North Shore Textiles',
        contactPerson: 'Jamie Lee',
        contactDetails: 'orders@example.test',
        leadTimeDays: 14,
        status: 'Active',
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '12',
      name: 'North Shore Textiles',
      status: 'Active',
    })
    expect(statements[1]).toContain('insert into public.suppliers')
  })

  it('prevents deleting suppliers referenced by purchase orders', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select supplier_id')) return [{ supplier_id: 12 }]
      if (query.includes('as has_purchase_orders')) {
        return [{ has_purchase_orders: true, has_products: false }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(request('delete-supplier', { supplierId: '12' }))

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('Deactivate it instead')
    expect(statements.some((query) => query.startsWith('delete from public.suppliers'))).toBe(false)
  })

  it('rejects a duplicate color child for its size parent', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.includes('from public.product_sizes ps')) {
        return [{ product_id: 7, product_name: 'Linen Tee', size_name: 'M' }]
      }
      if (query.startsWith('insert into public.colors')) return []
      if (query.startsWith('select color_id, color_name')) {
        return [{ color_id: 12, color_name: 'Black' }]
      }
      if (query.startsWith('select 1 from public.product_variants')) return [{}]
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-variant', {
        productSizeId: '9',
        color: 'black',
        price: 500,
        cost: 200,
        openingStock: 0,
        reorderPoint: 5,
        safetyStock: 3,
      }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('color already exists')
    expect(statements).toHaveLength(4)
  })

  it('can deactivate a variant for storefront and integration visibility', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('update public.product_variants')) {
        return [{ variant_id: 51, sku: 'TL-7-51-M-BLACK' }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('set-variant-active', { variantId: '51', isActive: false }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result).toEqual({
      id: '51',
      isActive: false,
      sku: 'TL-7-51-M-BLACK',
    })
    expect(statements[0]).toContain('set active =')
  })

  it('updates variant pricing and stock thresholds without changing its SKU or balance', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select v.variant_id, v.product_id')) {
        return [
          {
            variant_id: 51,
            product_id: 7,
            product_size_id: 9,
            size_id: 3,
            color_id: 12,
            sku: 'TL-7-51-M-BLACK',
            category_name: 'Tops',
          },
        ]
      }
      if (query.startsWith('select size_id, size_system, size_name')) {
        return [{ size_id: 3, size_system: 'apparel_alpha', size_name: 'M' }]
      }
      if (query.startsWith('insert into public.colors')) return []
      if (query.startsWith('select color_id, color_name')) {
        return [{ color_id: 12, color_name: 'Black' }]
      }
      if (query.startsWith('update public.product_variants')) {
        return [{ variant_id: 51, sku: 'TL-7-51-M-BLACK' }]
      }
      if (query.startsWith('insert into public.inventory')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('update-variant', {
        variantId: '51',
        sizeOptionId: '3',
        color: 'Black',
        price: 600,
        cost: 250,
        reorderPoint: 8,
        safetyStock: 4,
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '51',
      sku: 'TL-7-51-M-BLACK',
      size: 'M',
      color: 'Black',
    })
    expect(statements.some((query) => query.includes('set price ='))).toBe(true)
    expect(
      statements.some((query) => query.includes('set reorder_point = excluded.reorder_point')),
    ).toBe(true)
    expect(statements.some((query) => query.includes('quantity_on_hand ='))).toBe(false)
  })

  it('changes size and color only when the variant has no stock or transaction history', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select v.variant_id, v.product_id')) {
        return [
          {
            variant_id: 51,
            product_id: 7,
            product_size_id: 9,
            size_id: 3,
            color_id: 12,
            sku: 'TL-7-51-M-BLACK',
            category_name: 'Tops',
          },
        ]
      }
      if (query.startsWith('select size_id, size_system, size_name')) {
        return [{ size_id: 4, size_system: 'apparel_alpha', size_name: 'L' }]
      }
      if (query.startsWith('insert into public.colors')) {
        return [{ color_id: 13, color_name: 'White' }]
      }
      if (query.includes('as has_history')) return [{ has_history: false }]
      if (query.startsWith('select 1')) return []
      if (query.startsWith('insert into public.product_sizes')) return [{ product_size_id: 10 }]
      if (query.includes('where sku =')) return []
      if (query.startsWith('update public.product_variants')) {
        return [{ variant_id: 51, sku: 'TL-7-51-L-WHITE' }]
      }
      if (query.startsWith('insert into public.inventory')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('update-variant', {
        variantId: '51',
        sizeOptionId: '4',
        color: 'White',
        price: 600,
        cost: 250,
        reorderPoint: 8,
        safetyStock: 4,
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toMatchObject({
      id: '51',
      sku: 'TL-7-51-L-WHITE',
      size: 'L',
      color: 'White',
    })
    expect(statements.some((query) => query.includes('set product_size_id ='))).toBe(true)

    const blocked = setupTransaction((query) => {
      if (query.startsWith('select v.variant_id, v.product_id')) {
        return [
          {
            variant_id: 51,
            product_id: 7,
            product_size_id: 9,
            size_id: 3,
            color_id: 12,
            sku: 'TL-7-51-M-BLACK',
            category_name: 'Tops',
          },
        ]
      }
      if (query.startsWith('select size_id, size_system, size_name')) {
        return [{ size_id: 4, size_system: 'apparel_alpha', size_name: 'L' }]
      }
      if (query.startsWith('insert into public.colors'))
        return [{ color_id: 13, color_name: 'White' }]
      if (query.includes('as has_history')) return [{ has_history: true }]
      throw new Error(`Unexpected query: ${query}`)
    })
    const blockedResponse = await handleOperation(
      request('update-variant', {
        variantId: '51',
        sizeOptionId: '4',
        color: 'White',
        price: 600,
        cost: 250,
        reorderPoint: 8,
        safetyStock: 4,
      }),
    )

    expect(blockedResponse.status).toBe(400)
    expect((await blockedResponse.json()).error).toContain('stock or sales, order, purchase')
    expect(
      blocked.statements.some((query) => query.startsWith('update public.product_variants')),
    ).toBe(false)
  })

  it('denies catalog edits to sales staff before querying the database', async () => {
    getCurrentUser.mockResolvedValue({ ...manager, role: 'sales' })
    const { tx } = setupTransaction(() => {
      throw new Error('The database should not be queried.')
    })

    const response = await handleOperation(
      request('update-product', {
        productId: '7',
        name: 'Updated name',
        categoryId: '2',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toContain('not allowed')
    expect(tx).not.toHaveBeenCalled()
  })

  it('rejects duplicate category names case-insensitively', async () => {
    const { statements } = setupTransaction((query) =>
      query.includes('lower(category_name)') ? [{}] : [],
    )

    const response = await handleOperation(request('create-category', { name: 'tops' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toContain('already in use')
    expect(statements).toHaveLength(1)
  })

  it('rejects duplicate variants in a manually entered TikTok order', async () => {
    const { statements } = setupTransaction(() => {
      throw new Error('Invalid item quantities must be rejected before database queries.')
    })

    const response = await handleOperation(
      request('customer-tiktok-order-create', {
        externalReference: 'TT-1001',
        customerName: 'Customer',
        customerEmail: 'customer@example.test',
        customerPhone: '09123456789',
        recipientName: 'Customer',
        shippingPhone: '09123456789',
        province: 'Metro Manila',
        city: 'Manila',
        barangay: 'Ermita',
        streetAddress: '1 Test Street',
        paymentMethod: 'cod',
        items: [
          { variantId: '4', quantity: 1 },
          { variantId: '4', quantity: 2 },
        ],
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toContain('unique quantity')
    expect(statements).toHaveLength(0)
  })
})
