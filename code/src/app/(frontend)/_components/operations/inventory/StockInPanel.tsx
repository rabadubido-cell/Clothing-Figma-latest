import { useState } from 'react'
import { PackagePlus, LoaderCircle } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { useEffect } from 'react'
import { useInventoryOperation } from './useInventoryOperation'

export function StockInPanel({ data, onClose, onComplete, productId, variantId: requestedVariantId }: { data: OperationsData; onClose?: () => void; onComplete: (message: string) => void; productId: string; variantId: string }) {
  const { complete, error, pending } = useInventoryOperation({ onClose, onComplete })
  const activeProducts = data.products.filter((product) => product.status !== 'Archived')
  const initialProductId = productId ?? activeProducts[0]?.id ?? ''
  const [selectedProductId, setSelectedProductId] = useState(initialProductId)
  const variants = data.variants.filter((variant) => variant.productId === selectedProductId)
  const [variantId, setVariantId] = useState(requestedVariantId ?? variants[0]?.id ?? '')
  const [quantity, setQuantity] = useState(1)
  const [reference, setReference] = useState(`STOCK-${new Date().toISOString().slice(0, 10)}`)
  useEffect(() => {
    const requested = data.variants.find(
      (variant) => variant.id === requestedVariantId && variant.productId === selectedProductId,
    )
    const firstVariant = data.variants.find((variant) => variant.productId === selectedProductId)
    setVariantId(requested?.id ?? firstVariant?.id ?? '')
  }, [data.variants, requestedVariantId, selectedProductId])
  const selectedProduct = data.products.find((product) => product.id === selectedProductId)
  const selectedVariant = data.variants.find((variant) => variant.id === variantId)
  return (
    <div className="space-y-5">
      <label>
        <span className="form-label">Product</span>
        <select
          className="field"
          onChange={(event) => setSelectedProductId(event.target.value)}
          value={selectedProductId}
        >
          {activeProducts.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} · {product.styleCode}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="form-label">Variant</span>
        <select
          className="field"
          onChange={(event) => setVariantId(event.target.value)}
          value={variantId}
        >
          {variants.map((variant) => (
            <option key={variant.id} value={variant.id}>
              {variant.sku} · {variant.color} / {variant.size}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="form-label">Quantity received</span>
          <input
            className="field"
            min={1}
            onChange={(event) => setQuantity(Number(event.target.value))}
            type="number"
            value={quantity}
          />
        </label>
        <label>
          <span className="form-label">Reference</span>
          <input
            className="field"
            onChange={(event) => setReference(event.target.value)}
            value={reference}
          />
        </label>
      </div>
      <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        <strong className="block text-slate-900">{selectedProduct?.name}</strong>
        <span className="mt-1 block">
          {selectedVariant?.sku} · {selectedVariant?.color} / {selectedVariant?.size} · current
          stock {selectedVariant?.stock ?? 0}
        </span>
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">
          Cancel
        </button>
        <button
          className="primary-button"
          disabled={pending || !selectedVariant || quantity < 1 || !reference.trim()}
          onClick={() =>
            complete(
              {
                action: 'stock-in',
                productId: selectedProductId,
                quantity,
                reference,
                size: selectedVariant?.size,
                variantId,
              },
              (result) =>
                `${result?.quantity} units added to ${result?.sku}. New balance: ${result?.balance}.`,
            )
          }
          type="button"
        >
          {pending ? (
            <LoaderCircle className="animate-spin" size={16} />
          ) : (
            <PackagePlus size={16} />
          )}
          Add stock
        </button>
      </div>
    </div>
  )
}
