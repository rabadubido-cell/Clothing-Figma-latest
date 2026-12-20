'use client'

import { ClipboardList, LoaderCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'

type Props = {
  data: OperationsData
  initialSku?: string
  onClose: () => void
  onComplete: (message: string) => void
  role: string
}

async function runOperation(body: Record<string, unknown>) {
  const response = await fetch('/api/app/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = (await response.json()) as {
    error?: string
    result?: { number?: string; sku?: string }
  }
  if (!response.ok) throw new Error(result.error ?? 'Unable to create this purchase order.')
  return result.result
}

export function PurchaseOrderDraftPanel({ data, initialSku, onClose, onComplete, role }: Props) {
  const router = useRouter()
  const initialVariant =
    data.variants.find((variant) => variant.sku === initialSku) ?? data.variants[0]
  const activeSuppliers = data.suppliers.filter((supplier) => supplier.status === 'Active')
  const initialSupplier =
    activeSuppliers.find((supplier) =>
      data.supplierProducts.some(
        (item) => item.supplierId === supplier.id && item.variantId === initialVariant?.id,
      ),
    ) ??
    activeSuppliers.find((supplier) =>
      data.supplierProducts.some((item) => item.supplierId === supplier.id),
    )
  const initialSupplierProduct =
    data.supplierProducts.find(
      (item) => item.supplierId === initialSupplier?.id && item.variantId === initialVariant?.id,
    ) ?? data.supplierProducts.find((item) => item.supplierId === initialSupplier?.id)
  const [supplierId, setSupplierId] = useState(initialSupplier?.id ?? '')
  const [variantId, setVariantId] = useState(initialSupplierProduct?.variantId ?? '')
  const [quantity, setQuantity] = useState(200)
  const [unitCost, setUnitCost] = useState(
    initialSupplierProduct?.unitCost ?? initialVariant?.cost ?? 0,
  )
  const [batch, setBatch] = useState<
    { variantId: string; quantity: number; unitCost: number }[]
  >([])
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const selectedSupplierId = activeSuppliers.some((supplier) => supplier.id === supplierId)
    ? supplierId
    : (initialSupplier?.id ?? '')
  const supplierCatalog = data.supplierProducts.filter(
    (item) => item.supplierId === selectedSupplierId,
  )
  const availableVariants = data.variants.filter((variant) =>
    supplierCatalog.some((item) => item.variantId === variant.id),
  )
  const selectedVariant = availableVariants.find((variant) => variant.id === variantId)

  async function submit() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const merged = new Map<string, { variantId: string; quantity: number; unitCost: number }>()
      for (const line of [...batch, { variantId, quantity, unitCost }]) {
        if (!line.variantId || line.quantity <= 0) continue
        const previous = merged.get(line.variantId)
        merged.set(
          line.variantId,
          previous
            ? { ...line, quantity: previous.quantity + line.quantity }
            : { variantId: line.variantId, quantity: line.quantity, unitCost: line.unitCost },
        )
      }
      const items = [...merged.values()]
      if (!items.length) {
        setError('Add at least one item to the purchase order.')
        return
      }
      const result = await runOperation({
        action: 'create-purchase-order',
        supplierId: selectedSupplierId,
        items: items.map((line) => ({
          variantId: line.variantId,
          quantity: line.quantity,
          unitCost: line.unitCost,
        })),
      })
      onComplete(
        `Draft ${result?.number} created with ${items.length} item(s). It stays in Draft until submitted for approval.`,
      )
      router.refresh()
      onClose()
    } catch (poError) {
      setError(poError instanceof Error ? poError.message : 'Unable to continue.')
    } finally {
      setPending(false)
    }
  }

  if (!['procurement', 'manager'].includes(role)) {
    return (
      <div className="empty-state">
        <p className="font-semibold text-slate-900">Not permitted</p>
        <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
          Only procurement staff and managers can draft purchase orders.
        </p>
      </div>
    )
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <label>
        <span className="form-label">Supplier</span>
        <select
          className="field"
          onChange={(event) => {
            const nextSupplierId = event.target.value
            const nextCatalog = data.supplierProducts.filter(
              (item) => item.supplierId === nextSupplierId,
            )
            const nextProduct =
              nextCatalog.find((item) => item.variantId === variantId) ?? nextCatalog[0]
            setSupplierId(nextSupplierId)
            setVariantId(nextProduct?.variantId ?? '')
            setUnitCost(nextProduct?.unitCost ?? 0)
          }}
          value={selectedSupplierId}
        >
          {data.suppliers.map((supplier) => (
            <option
              disabled={supplier.status !== 'Active'}
              key={supplier.id}
              value={supplier.id}
            >
              {supplier.name} · lead time {supplier.leadTime} days
              {supplier.status !== 'Active' ? ' (inactive)' : ''}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="form-label">Variant</span>
        <select
          className="field"
          onChange={(event) => {
            setVariantId(event.target.value)
            const nextProduct = supplierCatalog.find(
              (item) => item.variantId === event.target.value,
            )
            const next = data.variants.find((variant) => variant.id === event.target.value)
            if (nextProduct) setUnitCost(nextProduct.unitCost)
            else if (next) setUnitCost(next.cost)
          }}
          value={variantId}
        >
          <option value="">Choose a catalog variant</option>
          {availableVariants.map((variant) => (
            <option key={variant.id} value={variant.id}>
              {variant.sku} · {variant.product} · {variant.color} / {variant.size}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="form-label">Quantity</span>
          <input
            className="field"
            min={1}
            onChange={(event) => setQuantity(Number(event.target.value))}
            required
            type="number"
            value={quantity}
          />
        </label>
        <label>
          <span className="form-label">Unit cost</span>
          <input
            className="field"
            min={0}
            onChange={(event) => setUnitCost(Number(event.target.value))}
            required
            step="0.01"
            type="number"
            value={unitCost}
          />
        </label>
      </div>
      <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        <strong className="block text-slate-900">{selectedVariant?.sku}</strong>
        <span className="mt-1 block">
          On hand {selectedVariant?.stock ?? 0} · inbound {selectedVariant?.inbound ?? 0} · 30-day
          sales {selectedVariant?.recentSales ?? 0} · reorder at{' '}
          {selectedVariant?.reorderPoint ?? 0}
        </span>
      </div>
      <div className="rounded-xl bg-teal-50 p-4 text-sm text-teal-900">
        The draft is saved with status <strong>Draft</strong>. Use "Submit for approval" on the
        purchase-order page to move it into manager review — no order is sent automatically.
      </div>
      {!activeSuppliers.length && (
        <p className="form-error">Add or activate a supplier before drafting orders.</p>
      )}
      {selectedSupplierId && !availableVariants.length && (
        <p className="form-error">
          This supplier has no catalog variants yet. Add products in the Suppliers page before
          drafting an order.
        </p>
      )}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="form-label">Order lines</span>
          <button
            className="secondary-button"
            disabled={!variantId || quantity < 1}
            onClick={() => {
              if (!variantId || quantity < 1) return
              setBatch((lines) => [
                ...lines.filter((line) => line.variantId !== variantId),
                { variantId, quantity, unitCost },
              ])
            }}
            type="button"
          >
            Add line
          </button>
        </div>
        {batch.length ? (
          <ul className="space-y-1 text-sm text-slate-600">
            {batch.map((line) => {
              const variant = data.variants.find((item) => item.id === line.variantId)
              return (
                <li className="flex items-center justify-between gap-2" key={line.variantId}>
                  <span>
                    {variant?.sku ?? line.variantId} × {line.quantity} @ {line.unitCost}
                  </span>
                  <button
                    className="text-action"
                    onClick={() =>
                      setBatch((lines) => lines.filter((item) => item.variantId !== line.variantId))
                    }
                    type="button"
                  >
                    Remove
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">
            Add the current variant as a line, then switch to another variant to order several
            products on one purchase order.
          </p>
        )}
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">
          Cancel
        </button>
        <button
          className="primary-button"
          disabled={
            pending || !selectedSupplierId || !selectedVariant || quantity < 1 || unitCost < 0
          }
          type="submit"
        >
          {pending ? (
            <LoaderCircle className="animate-spin" size={16} />
          ) : (
            <ClipboardList size={16} />
          )}
          Create draft
        </button>
      </div>
    </form>
  )
}
