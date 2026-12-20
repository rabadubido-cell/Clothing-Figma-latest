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
      if (query.startsWith('insert into public.sizes'))
        return [{ size_id: 3, size_name: 'M' }]
      if (query.startsWith('select variant_id from public.product_variants')) {
        return query.includes('product_size_id') ? [] : [{ variant_id: 51 }]
      }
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
            size: 'M',
            sizeSystem: 'apparel_alpha',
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
      variants: 1,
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
        return [{ order_reference: 'SALE-4', status: 'Completed', warehouse_id: 1 }]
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
      if (query.startsWith('insert into public.inventory (variant_id, warehouse_id')) return []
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

  it('rejects a stock transfer between the same warehouse without querying', async () => {
    const { statements } = setupTransaction(() => {
      throw new Error('The database should not be queried.')
    })

    const response = await handleOperation(
      request('create-transfer', {
        sourceWarehouseId: '1',
        destinationWarehouseId: '1',
        items: [{ variantId: '4', quantity: 1 }],
      }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('two different warehouses')
    expect(statements).toHaveLength(0)
  })

  it('ships a pending transfer by posting one transfer-out ledger row per item', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select transfer_id, transfer_number')) {
        return [
          {
            transfer_id: 9,
            transfer_number: 'TR-0009',
            source_warehouse_id: 1,
            destination_warehouse_id: 2,
            status: 'pending',
          },
        ]
      }
      if (query.startsWith('select variant_id, quantity from public.warehouse_transfer_items')) {
        return [{ variant_id: 4, quantity: 2 }]
      }
      if (query.startsWith('select quantity_on_hand from public.inventory')) {
        return [{ quantity_on_hand: 5 }]
      }
      if (query.startsWith('insert into public.inventory_transactions')) return []
      if (query.startsWith('insert into public.inventory ')) return []
      if (query.startsWith('update public.warehouse_transfers')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(request('ship-transfer', { transferId: '9' }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.result).toEqual({ id: '9', number: 'TR-0009', status: 'in_transit' })
    const ledgerInsert = statements.findIndex((query) =>
      query.startsWith('insert into public.inventory_transactions'),
    )
    expect(ledgerInsert).toBeGreaterThan(-1)
    expect(bindings[ledgerInsert]).toEqual(
      expect.arrayContaining([4, 1, 'TRANSFER_OUT', -2]),
    )
    expect(statements.some((query) => query.includes("status = 'in_transit'"))).toBe(true)
  })

  it('blocks starting a work order when a required material is short, before consuming anything', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select work_order_id, work_order_number')) {
        return [
          {
            work_order_id: 12,
            work_order_number: 'WO-0012',
            variant_id: 4,
            warehouse_id: 1,
            quantity: 10,
            status: 'released',
          },
        ]
      }
      if (query.startsWith('select wm.work_order_material_id')) {
        return [
          {
            work_order_material_id: 3,
            material_id: 7,
            quantity_required: 20,
            quantity_consumed: 0,
            quantity_on_hand: 5,
            material_name: 'Cotton Twill',
          },
        ]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('transition-work-order', { workOrderId: '12', workOrderAction: 'start' }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('Not enough Cotton Twill')
    expect(statements.some((query) => query.startsWith('update public.materials'))).toBe(false)
    expect(statements.some((query) => query.startsWith('insert into public.material_transactions'))).toBe(false)
  })
})

describe('warehouse-scoped inventory operations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentUser.mockResolvedValue(manager)
  })

  const variant = {
    variant_id: 4,
    product_id: 7,
    product_name: 'Linen Tee',
    sku: 'TL-7-4-M-BLACK',
    size: 'M',
    color: 'Black',
    stock: 10,
    reorder_point: 5,
    safety_stock: 3,
  }

  it('adjusts stock in the selected warehouse and posts the matching ledger row', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.includes('from public.product_variants v')) return [variant]
      if (query.startsWith('insert into public.inventory (variant_id, warehouse_id')) return []
      if (query.startsWith('select quantity_on_hand from public.inventory')) {
        return [{ quantity_on_hand: 10 }]
      }
      if (query.startsWith('insert into public.inventory_transactions')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('adjust-stock', {
        variantId: '4',
        warehouseId: '3',
        change: -2,
        reason: 'Damaged',
        reference: 'ADJ-1',
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      variantId: '4',
      warehouseId: '3',
      balance: 8,
    })
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.inventory_transactions'),
    )
    expect(bindings[ledger]).toEqual([4, 3, 'staff-1', 'ADJUSTMENT', -2, 'Damaged :: ADJ-1'])
  })

  it('receives stock into the selected warehouse', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.includes('from public.product_variants v')) return [variant]
      if (query.startsWith('insert into public.inventory (variant_id, warehouse_id')) return []
      if (query.startsWith('select quantity_on_hand from public.inventory')) {
        return [{ quantity_on_hand: 4 }]
      }
      if (query.startsWith('insert into public.inventory_transactions')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('stock-in', {
        productId: '7',
        size: 'M',
        variantId: '4',
        quantity: 3,
        reference: 'RCPT-X',
        warehouseId: '3',
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toMatchObject({ balance: 7, warehouseId: '3' })
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.inventory_transactions'),
    )
    expect(bindings[ledger]).toEqual([
      4,
      3,
      'staff-1',
      'RECEIPT',
      3,
      'Stock received into inventory :: RCPT-X',
    ])
  })

  it('records a sale against the selected warehouse', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select 1 from public.sales where order_reference')) return []
      if (query.includes('from public.product_variants v')) return [variant]
      if (query.startsWith('insert into public.sales')) return [{ sale_id: 21 }]
      if (query.startsWith('insert into public.sale_items')) return []
      if (query.startsWith('insert into public.inventory_transactions')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('record-sale', {
        orderReference: 'ORD-9',
        channel: 'In-store',
        warehouseId: '3',
        items: [{ variantId: '4', quantity: 2, unitPrice: 500 }],
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toMatchObject({
      saleId: '21',
      orderReference: 'ORD-9',
      warehouseId: '3',
      total: 1000,
    })
    const saleInsert = statements.findIndex((query) => query.startsWith('insert into public.sales'))
    expect(bindings[saleInsert]).toContain(3)
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.inventory_transactions'),
    )
    expect(bindings[ledger]).toEqual([
      4,
      3,
      'staff-1',
      'SALE',
      -2,
      'Sold via In-store :: ORD-9',
    ])
  })
})

describe('warehouses and transfers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentUser.mockResolvedValue(manager)
  })

  const variant = {
    variant_id: 4,
    product_id: 7,
    product_name: 'Linen Tee',
    sku: 'TL-7-4-M-BLACK',
    size: 'M',
    color: 'Black',
    stock: 10,
    reorder_point: 5,
    safety_stock: 3,
  }

  it('creates a non-default warehouse with an uppercase code', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select 1 from public.warehouses')) return []
      if (query.startsWith('insert into public.warehouses')) {
        return [{ warehouse_id: 8, warehouse_code: 'CEBU' }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-warehouse', {
        warehouseCode: 'cebu',
        warehouseName: 'Cebu Hub',
        address: 'Cebu City',
        contactPerson: 'Ana',
        contactPhone: '0912',
        isDefault: true,
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({ id: '8', code: 'CEBU', name: 'Cebu Hub' })
    const warehouseInsert = statements.findIndex((query) =>
      query.startsWith('insert into public.warehouses'),
    )
    expect(bindings[warehouseInsert]).toEqual([
      'CEBU',
      'Cebu Hub',
      'Cebu City',
      'Ana',
      '0912',
    ])
  })

  it('only allows an active warehouse to become the default', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select active from public.warehouses')) return [{ active: false }]
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('set-warehouse-default', { warehouseId: '8' }),
    )

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('Only an active warehouse')
    expect(statements.some((query) => query.startsWith('update public.warehouses'))).toBe(false)
  })

  it('deactivates a non-default warehouse', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select is_default from public.warehouses')) return [{ is_default: false }]
      if (query.startsWith('update public.warehouses')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('set-warehouse-active', { warehouseId: '8', active: false }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({ id: '8', active: false })
    expect(statements.some((query) => query.includes('set active ='))).toBe(true)
  })

  it('creates a pending transfer without posting stock until shipment', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select warehouse_id, active from public.warehouses')) {
        return [
          { warehouse_id: 2, active: true },
          { warehouse_id: 3, active: true },
        ]
      }
      if (query.includes('from public.product_variants v')) return [variant]
      if (query.startsWith('insert into public.inventory (variant_id, warehouse_id')) return []
      if (query.startsWith('select quantity_on_hand from public.inventory')) {
        return [{ quantity_on_hand: 10 }]
      }
      if (query.startsWith('insert into public.warehouse_transfers')) {
        return [{ transfer_id: 7, transfer_number: 'TR-000007' }]
      }
      if (query.startsWith('insert into public.warehouse_transfer_items')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-transfer', {
        sourceWarehouseId: '2',
        destinationWarehouseId: '3',
        notes: 'Move',
        items: [{ variantId: '4', quantity: 3 }],
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '7',
      number: 'TR-000007',
      status: 'pending',
    })
    const itemInsert = statements.findIndex((query) =>
      query.startsWith('insert into public.warehouse_transfer_items'),
    )
    expect(bindings[itemInsert]).toEqual([7, 4, 3])
    expect(statements.some((query) => query.startsWith('insert into public.inventory_transactions'))).toBe(false)
  })

  it('receives an in-transit transfer into the destination warehouse', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select transfer_id, transfer_number')) {
        return [
          {
            transfer_id: 9,
            transfer_number: 'TR-000009',
            source_warehouse_id: 2,
            destination_warehouse_id: 3,
            status: 'in_transit',
          },
        ]
      }
      if (query.startsWith('select variant_id, quantity from public.warehouse_transfer_items')) {
        return [{ variant_id: 4, quantity: 2 }]
      }
      if (query.startsWith('insert into public.inventory (variant_id, warehouse_id')) return []
      if (query.startsWith('select quantity_on_hand from public.inventory')) {
        return [{ quantity_on_hand: 5 }]
      }
      if (query.startsWith('insert into public.inventory_transactions')) return []
      if (query.startsWith('update public.warehouse_transfers')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(request('receive-transfer', { transferId: '9' }))

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '9',
      number: 'TR-000009',
      status: 'received',
    })
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.inventory_transactions'),
    )
    expect(bindings[ledger]).toEqual([
      4,
      3,
      'staff-1',
      'TRANSFER_IN',
      2,
      'Stock transfer received :: TR-000009',
    ])
  })

  it('cancels a pending transfer without posting stock', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select transfer_id, transfer_number')) {
        return [
          {
            transfer_id: 9,
            transfer_number: 'TR-000009',
            source_warehouse_id: 2,
            destination_warehouse_id: 3,
            status: 'pending',
          },
        ]
      }
      if (query.startsWith('select variant_id, quantity from public.warehouse_transfer_items')) {
        return [{ variant_id: 4, quantity: 2 }]
      }
      if (query.startsWith('update public.warehouse_transfers')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(request('cancel-transfer', { transferId: '9' }))

    expect(response.status).toBe(200)
    expect((await response.json()).result.status).toBe('cancelled')
    expect(statements.some((query) => query.startsWith('insert into public.inventory_transactions'))).toBe(false)
  })
})

describe('materials, work orders, and integrations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentUser.mockResolvedValue(manager)
  })

  it('creates a material and records opening stock as an adjustment', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select 1 from public.materials')) return []
      if (query.startsWith('insert into public.materials')) return [{ material_id: 11 }]
      if (query.startsWith('insert into public.material_transactions')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-material', {
        materialCode: 'cot-tw',
        materialName: 'Cotton Twill',
        materialType: 'Fabric',
        unit: 'meters',
        quantityOnHand: 25,
        reorderPoint: 10,
        safetyStock: 5,
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '11',
      code: 'COT-TW',
      name: 'Cotton Twill',
    })
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.material_transactions'),
    )
    expect(bindings[ledger]).toEqual([11, 25, 'staff-1'])
  })

  it('receives material quantity and records a receipt transaction', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('update public.materials')) return [{ quantity_on_hand: 35 }]
      if (query.startsWith('insert into public.material_transactions')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('receive-material', { materialId: '11', quantity: 10, reference: 'Delivery 1' }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({ id: '11', onHand: 35 })
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.material_transactions'),
    )
    expect(bindings[ledger]).toEqual([11, 10, 'Delivery 1', 'staff-1'])
  })

  it('adjusts material quantity only when stock stays non-negative', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('update public.materials')) return [{ quantity_on_hand: 8 }]
      if (query.startsWith('insert into public.material_transactions')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('adjust-material', { materialId: '11', change: -2, reason: 'Cycle count' }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({ id: '11', onHand: 8 })
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.material_transactions'),
    )
    expect(bindings[ledger]).toEqual([11, -2, 'Cycle count', 'staff-1'])
  })

  it('creates a draft work order with material requirements', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select active from public.warehouses')) return [{ active: true }]
      if (query.startsWith('select variant_id, product_id from public.product_variants')) {
        return [{ variant_id: 4, product_id: 7 }]
      }
      if (query.startsWith('select material_id from public.materials')) return [{ material_id: 9 }]
      if (query.startsWith('insert into public.work_orders')) {
        return [{ work_order_id: 12, work_order_number: 'WO-0012' }]
      }
      if (query.startsWith('insert into public.work_order_materials')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('create-work-order', {
        variantId: '4',
        warehouseId: '2',
        quantity: 5,
        dueDate: '2026-12-31',
        notes: 'Batch',
        materials: [{ materialId: '9', quantityRequired: 4 }],
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '12',
      number: 'WO-0012',
      status: 'draft',
    })
    const orderInsert = statements.findIndex((query) =>
      query.startsWith('insert into public.work_orders'),
    )
    expect(bindings[orderInsert]).toEqual([7, 4, 2, 5, '2026-12-31', 'Batch', 'staff-1'])
    const materialInsert = statements.findIndex((query) =>
      query.startsWith('insert into public.work_order_materials'),
    )
    expect(bindings[materialInsert]).toEqual([12, 9, 4])
  })

  it('starts a released work order by consuming only the outstanding material', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select work_order_id, work_order_number')) {
        return [
          {
            work_order_id: 12,
            work_order_number: 'WO-0012',
            variant_id: 4,
            warehouse_id: 1,
            quantity: 10,
            status: 'released',
          },
        ]
      }
      if (query.startsWith('select wm.work_order_material_id')) {
        return [
          {
            work_order_material_id: 3,
            material_id: 9,
            quantity_required: 20,
            quantity_consumed: 5,
            quantity_on_hand: 30,
            material_name: 'Cotton Twill',
          },
        ]
      }
      if (query.startsWith('update public.materials')) return []
      if (query.startsWith('update public.work_order_materials')) return []
      if (query.startsWith('insert into public.material_transactions')) return []
      if (query.startsWith('update public.work_orders')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('transition-work-order', { workOrderId: '12', workOrderAction: 'start' }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result.status).toBe('in_progress')
    const materialsUpdate = statements.findIndex((query) =>
      query.startsWith('update public.materials'),
    )
    expect(bindings[materialsUpdate]).toEqual([15, 9])
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.material_transactions'),
    )
    expect(bindings[ledger]).toEqual([
      9,
      15,
      'Consumed by work order WO-0012',
      'staff-1',
    ])
    expect(statements.some((query) => query.includes("status = 'in_progress'"))).toBe(true)
  })

  it('completes a work order by posting finished stock to its warehouse', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select work_order_id, work_order_number')) {
        return [
          {
            work_order_id: 12,
            work_order_number: 'WO-0012',
            variant_id: 4,
            warehouse_id: 2,
            quantity: 10,
            status: 'in_progress',
          },
        ]
      }
      if (query.startsWith('insert into public.inventory (variant_id, warehouse_id')) return []
      if (query.startsWith('select quantity_on_hand from public.inventory')) {
        return [{ quantity_on_hand: 4 }]
      }
      if (query.startsWith('insert into public.inventory_transactions')) return []
      if (query.startsWith('update public.work_orders')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('transition-work-order', { workOrderId: '12', workOrderAction: 'complete' }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result.status).toBe('completed')
    const ledger = statements.findIndex((query) =>
      query.startsWith('insert into public.inventory_transactions'),
    )
    expect(bindings[ledger]).toEqual([
      4,
      2,
      'staff-1',
      'PRODUCTION',
      10,
      'Finished goods completed :: WO-0012',
    ])
  })

  it('updates an integration connection in simulated mode', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('update public.integration_connections')) {
        return [
          {
            connection_id: 2,
            provider: 'payment',
            display_name: 'Pay',
            status: 'connected',
            mode: 'simulated',
            last_sync_at: null,
          },
        ]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('set-integration-connection', {
        provider: 'payment',
        connected: true,
        mode: 'simulated',
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '2',
      provider: 'payment',
      status: 'connected',
      mode: 'simulated',
    })
    const update = statements.findIndex((query) =>
      query.startsWith('update public.integration_connections'),
    )
    expect(bindings[update]).toEqual(['connected', 'simulated', 'staff-1', 'payment'])
  })

  it('rejects live integration mode when provider credentials are missing', async () => {
    const previousProvider = process.env.PAYMENT_PROVIDER_SECRET_KEY
    const previousWebhook = process.env.PAYMENT_WEBHOOK_SECRET
    delete process.env.PAYMENT_PROVIDER_SECRET_KEY
    delete process.env.PAYMENT_WEBHOOK_SECRET
    try {
      const { statements } = setupTransaction(() => {
        throw new Error('The database should not be queried.')
      })

      const response = await handleOperation(
        request('set-integration-connection', {
          provider: 'payment',
          connected: true,
          mode: 'live',
        }),
      )

      expect(response.status).toBe(400)
      expect((await response.json()).error).toContain('requires provider credentials')
      expect(statements).toHaveLength(0)
    } finally {
      if (previousProvider === undefined) delete process.env.PAYMENT_PROVIDER_SECRET_KEY
      else process.env.PAYMENT_PROVIDER_SECRET_KEY = previousProvider
      if (previousWebhook === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET
      else process.env.PAYMENT_WEBHOOK_SECRET = previousWebhook
    }
  })

  it('rejects live integration mode even when credentials are configured', async () => {
    const previousProvider = process.env.PAYMENT_PROVIDER_SECRET_KEY
    const previousWebhook = process.env.PAYMENT_WEBHOOK_SECRET
    process.env.PAYMENT_PROVIDER_SECRET_KEY = 'configured'
    process.env.PAYMENT_WEBHOOK_SECRET = 'configured'
    try {
      const { statements } = setupTransaction(() => {
        throw new Error('The database should not be queried.')
      })

      const response = await handleOperation(
        request('set-integration-connection', {
          provider: 'payment',
          connected: true,
          mode: 'live',
        }),
      )

      expect(response.status).toBe(400)
      expect((await response.json()).error).toContain('not enabled yet')
      expect(statements).toHaveLength(0)
    } finally {
      if (previousProvider === undefined) delete process.env.PAYMENT_PROVIDER_SECRET_KEY
      else process.env.PAYMENT_PROVIDER_SECRET_KEY = previousProvider
      if (previousWebhook === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET
      else process.env.PAYMENT_WEBHOOK_SECRET = previousWebhook
    }
  })

  it('upserts a channel mapping for an existing variant', async () => {
    const { bindings, statements } = setupTransaction((query) => {
      if (query.startsWith('select 1 from public.product_variants where variant_id')) return [{}]
      if (query.startsWith('select variant_id from public.channel_product_mappings')) return []
      if (query.startsWith('insert into public.channel_product_mappings')) {
        return [
          {
            mapping_id: 5,
            provider: 'tiktok-shop',
            variant_id: 4,
            external_product_id: 'TT-P',
            external_sku: 'TT-S',
          },
        ]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('upsert-channel-mapping', {
        variantId: '4',
        externalProductId: 'TT-P',
        externalSku: 'TT-S',
      }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({
      id: '5',
      provider: 'tiktok-shop',
      variantId: '4',
      externalProductId: 'TT-P',
      externalSku: 'TT-S',
    })
    const insert = statements.findIndex((query) =>
      query.startsWith('insert into public.channel_product_mappings'),
    )
    expect(bindings[insert]).toEqual(['tiktok-shop', 4, 'TT-P', 'TT-S'])
  })

  it('deletes a channel mapping by id', async () => {
    setupTransaction((query) => {
      if (query.startsWith('delete from public.channel_product_mappings')) {
        return [{ mapping_id: 5 }]
      }
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(
      request('delete-channel-mapping', { mappingId: '5' }),
    )

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({ id: '5', deleted: true })
  })

  it('marks queued email outbox rows as simulated', async () => {
    const { statements } = setupTransaction((query) => {
      if (query.startsWith('select email_id, to_email, subject, body_text, template, attempts')) {
        return [
          {
            email_id: 1,
            to_email: 'one@example.test',
            subject: 'One',
            body_text: 'Body',
            template: 'order-status',
            attempts: 0,
          },
          {
            email_id: 2,
            to_email: 'two@example.test',
            subject: 'Two',
            body_text: 'Body',
            template: 'order-status',
            attempts: 0,
          },
        ]
      }
      if (query.startsWith('update public.email_outbox')) return []
      throw new Error(`Unexpected query: ${query}`)
    })

    const response = await handleOperation(request('process-email-outbox', {}))

    expect(response.status).toBe(200)
    expect((await response.json()).result).toEqual({ processed: 2 })
    const updates = statements.filter((query) => query.startsWith('update public.email_outbox'))
    expect(updates).toHaveLength(2)
    expect(updates[0]).toContain("status = 'simulated'")
    expect(updates[0]).toContain('simulated-email')
  })
})
