import Image from 'next/image'
import { useState } from 'react'
import { Archive, ArrowRight, Plus } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { Empty, Status } from '../WorkspacePrimitives'
import { ProductDetailsModal } from './ProductDetailsModal'

export function ProductsView({
  data,
  query,
  onArchive,
  onArchiveList,
  onAddProduct,
  onAddVariant,
  onEdit,
  onImageChange,
  onReplenish,
  onStockIn,
  notice,
  readOnly,
}: {
  data: OperationsData
  query: string
  readOnly: boolean
  onArchive: (productId: string) => void
  onArchiveList: () => void
  onAddProduct: () => void
  onAddVariant: (productId: string) => void
  onEdit: (productId: string) => void
  onImageChange: (message: string) => void
  onReplenish: (sku: string) => void
  onStockIn: (productId: string, variantId: string) => void
  notice: string
}) {
  const canArchive = !readOnly
  const canStockIn = !readOnly
  const canManageImages = !readOnly
  const activeProducts = data.products.filter((product) => product.status !== 'Archived')
  const archivedCount = data.products.length - activeProducts.length
  const filtered = activeProducts.filter((product) =>
    `${product.name} ${product.styleCode} ${product.category}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  const [selectedID, setSelectedID] = useState('')
  const selected = activeProducts.find((product) => product.id === selectedID)
  const variants = data.variants.filter((variant) => variant.productId === selected?.id)

  if (!activeProducts.length) {
    return (
      <section className="surface">
        <Empty
          action={
            archivedCount ? (
              <button className="secondary-button" onClick={onArchiveList} type="button">
                <Archive size={15} /> View archive ({archivedCount})
              </button>
            ) : undefined
          }
          body="Create a product style and its size and color variants to start the catalog."
          title="No active products"
        />
      </section>
    )
  }

  return (
    <div className="products-showcase space-y-6">
      <section className="surface">
        <div className="product-showcase-toolbar">
          <div>
            <p className="text-sm font-semibold text-slate-950">Product catalog</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {filtered.length} active {filtered.length === 1 ? 'style' : 'styles'} · select a card
              to inspect its variants
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="secondary-button" onClick={onArchiveList} type="button">
              <Archive size={14} /> Archived styles ({archivedCount})
            </button>
            {canManageImages && (
              <button className="primary-button" onClick={onAddProduct} type="button">
                <Plus size={15} /> Add product
              </button>
            )}
          </div>
        </div>

        {filtered.length ? (
          <div className="product-card-grid">
            {filtered.map((product) => {
              const productVariants = data.variants.filter(
                (variant) => variant.productId === product.id,
              )
              const lowCount = productVariants.filter(
                (variant) => variant.available <= variant.reorderPoint,
              ).length
              const available = productVariants.reduce((sum, variant) => sum + variant.available, 0)
              const sizes = [...new Set(productVariants.map((variant) => variant.size))]
              const cover = product.images[0]
              return (
                <button
                  aria-haspopup="dialog"
                  className={`product-card group ${selected?.id === product.id ? 'product-card-selected' : ''}`}
                  key={product.id}
                  onClick={() => setSelectedID(product.id)}
                  type="button"
                >
                  <span className="product-card-media">
                    {cover ? (
                      <Image
                        alt={cover.alt}
                        className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        fill
                        sizes="(max-width: 640px) 88vw, (max-width: 1280px) 40vw, 24vw"
                        src={cover.url}
                      />
                    ) : (
                      <span className="product-card-placeholder">
                        <span>{product.name.slice(0, 2).toUpperCase()}</span>
                        <small>Product image</small>
                      </span>
                    )}
                    <span className="product-card-status">
                      <Status value={lowCount ? `${lowCount} low stock` : 'Healthy'} />
                    </span>
                  </span>
                  <span className="product-card-body">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 text-left">
                        <strong>{product.name}</strong>
                        <small>
                          {product.styleCode} · {product.category}
                        </small>
                      </span>
                      <ArrowRight className="shrink-0 text-slate-300" size={17} />
                    </span>
                    <span className="product-card-stats">
                      <span>
                        <b>{productVariants.length}</b>
                        <small>Variants</small>
                      </span>
                      <span>
                        <b>{available}</b>
                        <small>Available</small>
                      </span>
                    </span>
                    <span className="product-size-chips">
                      {sizes.length ? (
                        sizes.map((size) => <i key={size}>{size}</i>)
                      ) : (
                        <small>No sizes configured</small>
                      )}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <Empty
            body="Try a different search in the top navigation."
            title="No matching products"
          />
        )}
      </section>

      {selected && (
        <ProductDetailsModal
          selected={selected}
          variants={variants}
          canArchive={canArchive}
          canManageImages={canManageImages}
          canStockIn={canStockIn}
          onClose={() => setSelectedID('')}
          onArchive={onArchive}
          onAddVariant={onAddVariant}
          onEdit={onEdit}
          onImageChange={onImageChange}
          onReplenish={onReplenish}
          onStockIn={onStockIn}
          notice={notice}
        />
      )}
    </div>
  )
}
