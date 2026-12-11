'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import type { OperationsData } from '@/backend/operations/data'

const pageSize = 8

type Props = {
  canManage: boolean
  catalog: OperationsData['supplierProducts']
  onCreateProduct: () => void
  onNotice: (message: string) => void
  supplier: OperationsData['suppliers'][number]
}

export function SupplierCatalogPanel({
  canManage,
  catalog,
  onCreateProduct,
  onNotice,
  supplier,
}: Props) {
  const router = useRouter()
  const supplierCatalog = catalog.filter((item) => item.supplierId === supplier.id)
  const productGroups: {
    id: string
    name: string
    category: string
    items: typeof supplierCatalog
  }[] = []

  for (const item of supplierCatalog) {
    let group = productGroups.find((entry) => entry.id === item.productId)
    if (!group) {
      group = {
        id: item.productId,
        name: item.product,
        category: item.category,
        items: [],
      }
      productGroups.push(group)
    }
    group.items.push(item)
  }

  const [page, setPage] = useState(1)
  const [pendingKey, setPendingKey] = useState('')
  const [error, setError] = useState('')
  const pendingRef = useRef(false)
  const pageCount = Math.max(1, Math.ceil(productGroups.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleGroups = productGroups.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  async function runOperation(key: string, body: object, successMessage: string) {
    if (pendingRef.current) return false
    pendingRef.current = true
    setPendingKey(key)
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update this supplier catalog.')
      onNotice(successMessage)
      router.refresh()
      return true
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Unable to update this supplier catalog.',
      )
      return false
    } finally {
      pendingRef.current = false
      setPendingKey('')
    }
  }

  async function saveExistingItem(
    event: FormEvent<HTMLFormElement>,
    item: (typeof supplierCatalog)[number],
  ) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    await runOperation(
      item.variantId,
      {
        action: 'upsert-supplier-product',
        supplierId: supplier.id,
        variantId: item.variantId,
        supplierSku: formData.get('supplierSku'),
        unitCost: Number(formData.get('unitCost')),
      },
      `Catalog item updated for ${supplier.name}.`,
    )
  }

  return (
    <section className="space-y-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-slate-950">
            Products supplied
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {productGroups.length} products · {supplierCatalog.length} variants from {supplier.name}
          </p>
        </div>
        {canManage && (
          <button
            className="primary-button self-start sm:self-auto"
            onClick={onCreateProduct}
            type="button"
          >
            Create product from this supplier
          </button>
        )}
      </header>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {productGroups.length ? (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {visibleGroups.map((group) => (
              <article className="surface min-w-0 p-4" key={group.id}>
                <h3 className="break-words text-base font-semibold leading-5 text-slate-950">
                  {group.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500">{group.category}</p>
                <p className="mt-3 text-sm text-slate-700">
                  {group.items.length} supplied variant{group.items.length === 1 ? '' : 's'}
                </p>

                <details className="mt-4 border-t border-slate-200 pt-3">
                  <summary
                    aria-label={`Manage variants for ${group.name}`}
                    className="cursor-pointer rounded-sm text-sm font-medium text-teal-800 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    {canManage ? 'View and manage variants' : 'View variants'}
                  </summary>
                  <ul className="mt-3 divide-y divide-slate-200">
                    {group.items.map((item) => {
                      const keepsLastVariant = item.isExclusive && group.items.length === 1
                      return (
                        <li className="py-3 first:pt-0 last:pb-0" key={item.id}>
                          <p className="text-sm font-medium text-slate-900">
                            {item.size} · {item.color}
                          </p>
                          <p className="mt-1 break-all text-xs text-slate-500">
                            Store SKU: {item.sku}
                          </p>
                          {canManage ? (
                            <form
                              className="mt-3 space-y-2"
                              onSubmit={(event) => void saveExistingItem(event, item)}
                            >
                              <label>
                                <span className="form-label">Supplier SKU</span>
                                <input
                                  className="field"
                                  defaultValue={item.supplierSku ?? ''}
                                  maxLength={120}
                                  name="supplierSku"
                                />
                              </label>
                              <label>
                                <span className="form-label">Unit cost</span>
                                <input
                                  className="field"
                                  defaultValue={item.unitCost}
                                  min={0}
                                  name="unitCost"
                                  required
                                  step="0.01"
                                  type="number"
                                />
                              </label>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                <button
                                  aria-busy={pendingKey === item.variantId}
                                  className="text-action text-sm font-medium"
                                  disabled={pendingKey === item.variantId}
                                  type="submit"
                                >
                                  {pendingKey === item.variantId && (
                                    <LoaderCircle
                                      aria-hidden="true"
                                      className="animate-spin"
                                      size={14}
                                    />
                                  )}
                                  {pendingKey === item.variantId ? 'Saving…' : 'Save'}
                                </button>
                                <button
                                  aria-busy={pendingKey === item.variantId}
                                  aria-label={`Remove ${item.sku} from ${supplier.name}'s catalog`}
                                  className="inline-flex items-center gap-1 text-sm font-medium text-red-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                                  disabled={pendingKey === item.variantId || keepsLastVariant}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Remove ${item.sku} from ${supplier.name}'s catalog? Existing purchase orders will not change.`,
                                      )
                                    ) {
                                      void runOperation(
                                        item.variantId,
                                        {
                                          action: 'delete-supplier-product',
                                          supplierId: supplier.id,
                                          variantId: item.variantId,
                                        },
                                        `${item.sku} removed from ${supplier.name}'s catalog.`,
                                      )
                                    }
                                  }}
                                  type="button"
                                >
                                  {pendingKey === item.variantId && (
                                    <LoaderCircle
                                      aria-hidden="true"
                                      className="animate-spin"
                                      size={14}
                                    />
                                  )}
                                  {pendingKey === item.variantId ? 'Removing…' : 'Remove'}
                                </button>
                              </div>
                              {keepsLastVariant && (
                                <p className="text-xs text-slate-500">
                                  At least one variant must remain linked to this supplier.
                                </p>
                              )}
                            </form>
                          ) : (
                            <p className="mt-2 text-xs text-slate-600">
                              Supplier SKU: {item.supplierSku || '—'} · Unit cost: {item.unitCost}
                            </p>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </details>
              </article>
            ))}
          </div>
          {pageCount > 1 && (
            <nav
              aria-label="Supplier products pagination"
              className="flex items-center justify-between gap-4"
            >
              <button
                className="secondary-button"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
                type="button"
              >
                Previous
              </button>
              <p aria-live="polite" className="text-sm text-slate-600" role="status">
                Page {currentPage} of {pageCount}
              </p>
              <button
                className="secondary-button"
                disabled={currentPage === pageCount}
                onClick={() => setPage(currentPage + 1)}
                type="button"
              >
                Next
              </button>
            </nav>
          )}
        </>
      ) : (
        <div className="surface p-5">
          <p className="text-sm text-slate-600">
            No products are linked to this supplier yet.
            {canManage ? ' Create a product here to assign it exclusively to this supplier.' : ''}
          </p>
        </div>
      )}
    </section>
  )
}
