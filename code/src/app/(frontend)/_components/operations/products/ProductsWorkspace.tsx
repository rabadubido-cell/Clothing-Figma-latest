'use client'

import { useState } from 'react'
import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { useSuggestedPO } from '../purchase-orders/SuggestedPOModal'
import { EditStyleModal } from './EditStyleModal'
import { ProductArchiveModal } from './ProductArchiveModal'
import { ArchiveProductModal } from './ArchiveProductModal'
import { StockInModal } from '../inventory/StockInModal'
import { AddProductModal } from './AddProductModal'
import { AddVariantModal } from './AddVariantModal'
import { ProductsView } from './ProductsView'

export function ProductsWorkspace() {
  const { data, query, readOnly, notice, showNotice } = useWorkspace()
  const [action, setAction] = useState<
    | { type: 'add-product' | 'archive-list' }
    | { type: 'add-variant' | 'edit' | 'archive'; productId: string }
    | { type: 'stock-in'; productId: string; variantId: string }
    | null
  >(null)
  const close = () => setAction(null)
  const suggestion = useSuggestedPO()
  return (
    <>
      <WorkspaceHeading />
      <ProductsView
        data={data}
        query={query}
        readOnly={readOnly}
        notice={notice}
        onImageChange={showNotice}
        onAddProduct={() => setAction({ type: 'add-product' })}
        onArchiveList={() => setAction({ type: 'archive-list' })}
        onArchive={(productId) => setAction({ type: 'archive', productId })}
        onAddVariant={(productId) => setAction({ type: 'add-variant', productId })}
        onEdit={(productId) => setAction({ type: 'edit', productId })}
        onStockIn={(productId, variantId) => setAction({ type: 'stock-in', productId, variantId })}
        onReplenish={suggestion.open}
      />
      {suggestion.dialog}
      {action?.type === 'add-product' && <AddProductModal onClose={close} />}
      {action?.type === 'add-variant' && <AddVariantModal onClose={close} productId={action.productId} />}
      {action?.type === 'edit' && <EditStyleModal onClose={close} onComplete={showNotice} product={data.products.find((item) => item.id === action.productId)} />}
      {action?.type === 'archive-list' && <ProductArchiveModal onClose={close} />}
      {action?.type === 'archive' && <ArchiveProductModal onClose={close} productId={action.productId} />}
      {action?.type === 'stock-in' && <StockInModal onClose={close} productId={action.productId} variantId={action.variantId} />}
    </>
  )
}
