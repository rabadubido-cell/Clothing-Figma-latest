'use client'

import Image from 'next/image'
import { useState } from 'react'
import { PackageOpen, Search, Plus, ArrowRight } from 'lucide-react'
import type { OperationsData } from '@/backend/operations/data'
import { useRouter } from 'next/navigation'
import { matchesCatalogProductQuery } from '@/domain/catalog/search'
import { sizeSystemsForCategory, type SizeSystem } from '@/domain/catalog/sizing'


type ProductsViewProps = {
  activeProductId?: string
  data: OperationsData
  query: string
  role: string
  onQueryChange: (query: string) => void
  onAddProduct: () => void
  onOpenProduct: (productId: string) => void
}

export function ProductsView({
  activeProductId,
  data,
  query,
  role,
  onQueryChange,
  onAddProduct,
  onOpenProduct,
}: ProductsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const filtered = data.products.filter((product) => {
    const variants = data.variants.filter((variant) => variant.productId === product.id)
    if (!matchesCatalogProductQuery(product, variants, query)) return false
    if (categoryFilter !== 'all' && product.category !== categoryFilter) return false

    const outOfStock = variants.length > 0 && variants.every((variant) => variant.available <= 0)
    const needsAttention = variants.some((variant) => variant.available <= variant.reorderPoint)
    if (stockFilter === 'needs-attention' && !needsAttention) return false
    if (stockFilter === 'out-of-stock' && !outOfStock) return false
    if (stockFilter === 'no-variants' && variants.length > 0) return false
    return true
  })

  const canCreate = ['administrator', 'inventory', 'manager'].includes(role)

  return (
    <section className="catalog-shell">
      <div className="catalog-toolbar">
        <div>
          <h2>Style catalog</h2>
          <p>
            {filtered.length} of {data.products.length} styles · search by style, SKU, color, or size
          </p>
        </div>
        <div className="catalog-controls">
          <label className="catalog-mobile-search">
            <Search aria-hidden="true" size={16} />
            <input
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search styles, SKUs, colors, sizes"
              type="search"
              value={query}
            />
          </label>
          <label>
            <span className="sr-only">Filter by category</span>
            <select
              aria-label="Filter by category"
              className="catalog-filter"
              onChange={(event) => setCategoryFilter(event.target.value)}
              value={categoryFilter}
            >
              <option value="all">All categories</option>
              {data.categories.map((category) => (
                <option key={category.id} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by stock status</span>
            <select
              aria-label="Filter by stock status"
              className="catalog-filter"
              onChange={(event) => setStockFilter(event.target.value)}
              value={stockFilter}
            >
              <option value="all">All stock states</option>
              <option value="needs-attention">Needs attention</option>
              <option value="out-of-stock">Out of stock</option>
              <option value="no-variants">No variants</option>
            </select>
          </label>
          {canCreate && (
            <button className="primary-button" onClick={onAddProduct} type="button">
              <Plus aria-hidden="true" size={15} /> Add product
            </button>
          )}
        </div>
      </div>

      {filtered.length ? (
        <div className="catalog-card-grid">
          {filtered.map((product, index) => {
            const productVariants = data.variants.filter(
              (variant) => variant.productId === product.id,
            )
            const activeVariants = productVariants.filter((variant) => variant.isActive)
            const thumbnail =
              activeVariants.find((variant) => variant.images.length)?.images[0] ??
              productVariants.find((variant) => variant.images.length)?.images[0]
            const lowCount = activeVariants.filter(
              (variant) => variant.available <= variant.reorderPoint,
            ).length
            const available = activeVariants.reduce(
              (total, variant) => total + variant.available,
              0,
            )
            const sizes = [...new Set(activeVariants.map((variant) => variant.size))]
            const colors = [...new Set(activeVariants.map((variant) => variant.color))]
            const outOfStock =
              activeVariants.length > 0 && activeVariants.every((variant) => variant.available <= 0)
            const level = !activeVariants.length
              ? 'none'
              : outOfStock
                ? 'out'
                : lowCount
                  ? 'low'
                  : 'healthy'
            const stockLabel =
              level === 'none'
                ? productVariants.length
                  ? 'No active variants'
                  : 'No variants'
                : level === 'out'
                  ? 'Out of stock'
                  : level === 'low'
                    ? `${lowCount} low`
                    : 'Healthy'
            const needle = query.trim().toLowerCase()
            const matchingVariant = needle
              ? productVariants.find((variant) =>
                  `${variant.sku} ${variant.color} ${variant.size}`.toLowerCase().includes(needle),
                )
              : undefined

            return (
              <article
                className="catalog-card"
                data-active={activeProductId === product.id}
                data-level={level}
                key={product.id}
              >
                <button
                  aria-haspopup="dialog"
                  aria-label={`View details for ${product.name}`}
                  className="catalog-card-trigger"
                  onClick={() => onOpenProduct(product.id)}
                  type="button"
                >
                  <span aria-hidden="true" className="catalog-card-image-column">
                    <span className="catalog-card-image-slot">
                      {thumbnail ? (
                        <Image
                          alt=""
                          fill
                          loading={index === 0 ? 'eager' : 'lazy'}
                          sizes="72px"
                          src={thumbnail.url}
                          unoptimized={!thumbnail.optimized}
                        />
                      ) : (
                        <Plus size={18} />
                      )}
                    </span>
                  </span>
                  <span className="catalog-card-content">
                    <span className="catalog-card-meta">
                      <span>ID {product.styleCode}</span>
                      <span className="catalog-state" data-level={level}>
                        {stockLabel}
                      </span>
                    </span>
                    <span className="catalog-card-title">
                      <strong>{product.name}</strong>
                      <ArrowRight aria-hidden="true" size={17} />
                    </span>
                    <span className="catalog-card-category">{product.category}</span>
                    <span className="catalog-card-tags" aria-label="Variant colors and sizes">
                      {colors.length ? (
                        colors.slice(0, 3).map((color) => (
                          <span className="catalog-tag" key={color}>
                            {color}
                          </span>
                        ))
                      ) : (
                        <span className="catalog-tag catalog-tag-muted">No colors</span>
                      )}
                      {sizes.slice(0, 4).map((size) => (
                        <span className="catalog-tag catalog-size-tag" key={size}>
                          {size}
                        </span>
                      ))}
                      {sizes.length > 4 && (
                        <span className="catalog-tag catalog-tag-muted">+{sizes.length - 4}</span>
                      )}
                    </span>
                    <span className="catalog-card-stats">
                      <span>
                        <small>Variants</small>
                        <strong>{productVariants.length}</strong>
                      </span>
                      <span>
                        <small>Available</small>
                        <strong className="tabular">{available}</strong>
                      </span>
                    </span>
                    {matchingVariant && (
                      <span className="catalog-search-match">
                        Match: {matchingVariant.color} · {matchingVariant.size} ·{' '}
                        {matchingVariant.sku}
                      </span>
                    )}
                  </span>
                </button>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="empty-state">
          <PackageOpen aria-hidden="true" size={24} />
          <p className="mt-3 font-semibold text-slate-900">No styles yet</p>
          <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
            Create a product style and its size and color variants to start the catalog.
          </p>
          {canCreate && (
            <button className="primary-button" onClick={onAddProduct} type="button">
              <Plus aria-hidden="true" size={15} /> Add product
            </button>
          )}
        </div>
      )}
    </section>
  )
}