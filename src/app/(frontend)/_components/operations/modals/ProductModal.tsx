'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

type Variant = {
  id: string
  sku: string
  price: number
  available: number
  color: string
  size: string
}

type Product = {
  id: string
  name: string
  category: string
  description: string
  sku: string
  variants: Variant[]
}

type ProductModalProps = {
  productId: string
  onClose: () => void
  onSave: (product: Product) => void
}

export function ProductModal({ productId, onClose, onSave }: ProductModalProps) {
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedVariantId, setSelectedVariantId] = useState('')

  useEffect(() => {
    async function fetchProduct() {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get-product', productId }),
      })
      const body = (await response.json()) as { result?: Product | null }
      const p = body.result ?? null
      setProduct(p)
      setSelectedVariantId(p?.variants[0]?.id ?? '')
      setLoading(false)
    }
    fetchProduct()
  }, [productId])

  if (loading) {
    return <div>Loading product…</div>
  }

  if (!product) {
    return <div>Product not found.</div>
  }

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId) || product.variants[0]

  if (!selectedVariant) {
    return <div>This product has no variants.</div>
  }

  const handleSave = () => {
    onSave(product)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl mx-4 md:max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="flex md:flex-md">
          <div className="md:w-1/2 p-6 border-r md:border-b md:border-gray-200">
            <img
              src={selectedVariant.sku ? '/placeholder-product.jpg' : '/placeholder-product.jpg'}
              alt={product.name}
              className="w-full h-64 object-cover rounded-t-md mb-4"
            />
            <div className="space-y-3">
              {product.variants.map((variant) => (
                <button
                  key={variant.id}
                  onClick={() => setSelectedVariantId(variant.id)}
                  className="flex items-center rounded-md border-2 px-4 py-2 text-sm"
                >
                  <span className="font-medium">{variant.sku}</span>
                  <span className="ml-2 text-sm text-gray-600">{variant.color} / {variant.size}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="md:w-1/2 p-6">
            <h2 className="text-xl font-bold mb-4">{product.name}</h2>
            <p className="text-sm text-gray-500 mb-2">Category: {product.category}</p>
            <p className="text-sm text-gray-500 mb-2">SKU: {selectedVariant.sku}</p>
            <p className="text-sm text-gray-500 mb-2">Stock: {selectedVariant.available}</p>
            <p className="text-sm text-gray-500 mb-2">Description: {product.description || '—'}</p>
            <button
              onClick={handleSave}
              className="w-full rounded-md border border-primary bg-primary/10 px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/5 transition-colors"
            >
              Save changes
            </button>
            <button
              onClick={onClose}
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 mt-2 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}