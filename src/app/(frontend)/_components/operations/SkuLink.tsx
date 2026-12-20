'use client'

import { openProductById, productIdForSku } from './product-nav'

/** Renders a SKU that opens the product-details modal when clicked. */
export function SkuLink({ sku, productId }: { sku: string; productId?: string }) {
  const resolved = productId ?? productIdForSku(sku)
  if (!resolved) return <span>{sku}</span>
  return (
    <button
      className="text-left text-teal-700 hover:underline"
      onClick={() => openProductById(resolved)}
      type="button"
    >
      {sku}
    </button>
  )
}
