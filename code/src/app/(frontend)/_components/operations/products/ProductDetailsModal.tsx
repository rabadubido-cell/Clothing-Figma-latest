import { Archive, ClipboardList, PackageCheck, Plus, Settings2 } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { Empty, SectionHeading, Status } from '../WorkspacePrimitives'
import { OperationsModal } from '../OperationsModal'
import { ProductImageManager } from './ProductImageManager'

export function ProductDetailsModal({ selected, variants, canArchive, canManageImages, canStockIn, onClose, onArchive, onAddVariant, onEdit, onImageChange, onReplenish, onStockIn, notice }: {
  selected: OperationsData['products'][number]
  variants: OperationsData['variants']
  canArchive: boolean
  canManageImages: boolean
  canStockIn: boolean
  onClose: () => void
  onArchive: (productId: string) => void
  onAddVariant: (productId: string) => void
  onEdit: (productId: string) => void
  onImageChange: (message: string) => void
  onReplenish: (sku: string) => void
  onStockIn: (productId: string, variantId: string) => void
  notice: string
}) {
  return (
    <OperationsModal
      onClose={onClose}
      subtitle={`${selected.styleCode} · ${selected.category} · ${selected.season} · ${selected.supplier}`}
      title={selected.name}
      wide
    >
    <div className="product-detail space-y-6">
      {notice && (
        <p className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900" role="status">
          {notice}
        </p>
      )}
      <section className="product-detail-hero surface">
        <div className="product-detail-heading">
          <Status value={selected.status} />
          <div className="product-detail-actions">
            {canManageImages && (
              <button
                className="primary-button"
                onClick={() => onAddVariant(selected.id)}
                type="button"
              >
                <Plus size={15} /> Add variant
              </button>
            )}
            {canArchive && (
              <button
                className="secondary-button text-red-700"
                onClick={() => onArchive(selected.id)}
                type="button"
              >
                <Archive size={15} /> Archive
              </button>
            )}
            {canManageImages && (
              <button className="secondary-button" onClick={() => onEdit(selected.id)} type="button">
                <Settings2 size={15} /> Edit style
              </button>
            )}
          </div>
        </div>

        <div className="product-detail-overview">
          <ProductImageManager
            canManage={canManageImages}
            onComplete={onImageChange}
            product={selected}
          />
          <div className="product-status-panel">
            <div>
              <p className="product-eyebrow">Product status</p>
              <h3>Inventory by variant</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {selected.description ||
                  'Track every size and color independently. Stock changes are recorded against one SKU at a time.'}
              </p>
            </div>
            <div className="product-summary-stats">
              <div>
                <span>Variants</span>
                <strong>{variants.length}</strong>
              </div>
              <div>
                <span>On hand</span>
                <strong>{variants.reduce((sum, variant) => sum + variant.stock, 0)}</strong>
              </div>
              <div>
                <span>Available</span>
                <strong>{variants.reduce((sum, variant) => sum + variant.available, 0)}</strong>
              </div>
              <div>
                <span>Low stock</span>
                <strong>
                  {
                    variants.filter((variant) => variant.available <= variant.reorderPoint)
                      .length
                  }
                </strong>
              </div>
            </div>
            <div className="rounded-xl bg-teal-50 p-4 text-sm leading-6 text-teal-900">
              <strong className="block">Variant stock stays separate</strong>
              <span className="mt-1 block text-teal-800">
                Adding stock to one size or color never changes another variant.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="surface">
        <SectionHeading
          action={
            <span className="text-xs font-medium text-slate-500">{variants.length} SKUs</span>
          }
          subtitle="Each size and color has its own stock balance and replenishment action"
          title="Variants & size inventory"
        />
        {variants.length ? (
          <div className="variant-card-grid">
            {variants.map((variant) => {
              const low = variant.available <= variant.reorderPoint
              return (
                <article className="variant-stock-card" key={variant.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-500">
                        {variant.sku}
                      </p>
                      <h3>
                        {variant.color} · Size {variant.size}
                      </h3>
                    </div>
                    <Status value={low ? 'Low stock' : 'Healthy'} />
                  </div>
                  <div className="variant-balance">
                    <span>On hand</span>
                    <strong>{variant.stock}</strong>
                    <small>units for this variant only</small>
                  </div>
                  <div className="variant-stock-grid">
                    <div>
                      <span>Reserved</span>
                      <strong>{variant.reserved}</strong>
                    </div>
                    <div>
                      <span>Available</span>
                      <strong className={low ? 'text-amber-700' : ''}>
                        {variant.available}
                      </strong>
                    </div>
                    <div>
                      <span>Inbound</span>
                      <strong>{variant.inbound}</strong>
                    </div>
                    <div>
                      <span>Reorder at</span>
                      <strong>{variant.reorderPoint}</strong>
                    </div>
                  </div>
                  <div className="variant-card-actions">
                    {canStockIn && (
                      <button
                        className="primary-button justify-center"
                        onClick={() => onStockIn(selected.id, variant.id)}
                        type="button"
                      >
                        <PackageCheck size={15} /> Add stock
                      </button>
                    )}
                    {low && canStockIn && (
                      <button
                        className="secondary-button justify-center"
                        onClick={() => onReplenish(variant.sku)}
                        type="button"
                      >
                        <ClipboardList size={15} /> Replenish
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <Empty
            body="Add size and color variants before receiving stock."
            title="No variants configured"
          />
        )}
      </section>
    </div>
    </OperationsModal>
  )
}
