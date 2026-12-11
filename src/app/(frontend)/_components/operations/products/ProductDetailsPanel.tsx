'use client'

import { ClipboardList, LoaderCircle, PackageCheck, Pencil, Plus, Trash2 } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { sizeSystemLabel, sizeSystemsForCategory, type SizeSystem } from '@/domain/catalog/sizing'

type Props = {
  data: OperationsData
  productId: string
  role: string
  onAddVariants: (productId: string) => void
  onDelete: (productId: string) => void
  onEdit: (productId: string) => void
  onReplenish: (sku: string) => void
  onStockIn: (productId: string, variantId: string) => void
}

export function ProductDetailsPanel({
  data,
  productId,
  role,
  onAddVariants,
  onDelete,
  onEdit,
  onReplenish,
  onStockIn,
}: Props) {
  const router = useRouter()
  const [pendingVariantId, setPendingVariantId] = useState('')
  const [editingVariantId, setEditingVariantId] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const product = data.products.find((item) => item.id === productId)

  if (!product) {
    return (
      <p className="form-error" role="status">
        This product is no longer available. Close this panel and refresh the catalog.
      </p>
    )
  }

  const variants = data.variants.filter((variant) => variant.productId === product.id)
  const sizeGroups = data.sizeGroups.filter((size) => size.productId === product.id)
  const activeVariants = variants.filter((variant) => variant.isActive)
  const canCreate = ['administrator', 'inventory', 'manager'].includes(role)
  const canDelete = ['administrator', 'manager'].includes(role)
  const canStockIn = ['administrator', 'inventory', 'manager', 'production'].includes(role)
  const lowCount = activeVariants.filter(
    (variant) => variant.available <= variant.reorderPoint,
  ).length

  async function setVariantActive(variantId: string, isActive: boolean) {
    if (pendingVariantId) return
    setPendingVariantId(variantId)
    setActionError('')
    setActionMessage('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set-variant-active', isActive, variantId }),
      })
      const body = (await response.json()) as {
        error?: string
        result?: { sku?: string }
      }
      if (!response.ok) throw new Error(body.error ?? 'Unable to update this variant.')
      setActionMessage(
        `${body.result?.sku ?? 'Variant'} is now ${isActive ? 'active' : 'inactive'}.`,
      )
      router.refresh()
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update this variant.')
    } finally {
      setPendingVariantId('')
    }
  }

  return (
    <div className="catalog-detail-panel">
      <p className="catalog-description">
        {product.description || 'No catalog notes yet. Add fabric, fit, and product details here.'}
      </p>

      <dl className="catalog-summary">
        <div>
          <dt>Variants</dt>
          <dd>{variants.length}</dd>
        </div>
        <div>
          <dt>On hand</dt>
          <dd className="tabular">
            {variants.reduce((total, variant) => total + variant.stock, 0)}
          </dd>
        </div>
        <div>
          <dt>Available</dt>
          <dd className="tabular">
            {activeVariants.reduce((total, variant) => total + variant.available, 0)}
          </dd>
        </div>
        <div>
          <dt>Low stock</dt>
          <dd>{lowCount}</dd>
        </div>
      </dl>

      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}
      {actionMessage && (
        <p className="form-success" role="status">
          {actionMessage}
        </p>
      )}

      <section aria-labelledby="product-variants-heading" className="catalog-variants">
        <div className="catalog-section-heading">
          <h3 id="product-variants-heading">Sizes and colors</h3>
        </div>

        {sizeGroups.length ? (
          <div className="catalog-variant-list">
            {sizeGroups.map((size) => {
              const sizeVariants = variants.filter((variant) => variant.productSizeId === size.id)
              const activeSizeVariants = sizeVariants.filter((variant) => variant.isActive)
              const sizeStock = sizeVariants.reduce((total, variant) => total + variant.stock, 0)
              const sizeAvailable = activeSizeVariants.reduce(
                (total, variant) => total + variant.available,
                0,
              )

              return (
                <section className="catalog-variant" key={size.id}>
                  <div className="catalog-variant-heading">
                    <div>
                      <h4>
                        {size.size} <span>·</span> {sizeSystemLabel(size.sizeSystem as SizeSystem)}
                      </h4>
                    </div>
                    <strong className="tabular">{sizeStock} total on hand</strong>
                  </div>

                  <div className="catalog-variant-register">
                    <span aria-hidden="true" className="stock-register-line" />
                    <span>
                      {sizeVariants.length} colors · {activeSizeVariants.length} active
                    </span>
                    <strong className="tabular">{sizeAvailable} available</strong>
                  </div>

                  {sizeVariants.length ? (
                    <div className="catalog-variant-list">
                      {sizeVariants.map((variant) => {
                        const outOfStock = variant.isActive && variant.available <= 0
                        const low = variant.isActive && variant.available <= variant.reorderPoint
                        const level = !variant.isActive
                          ? 'inactive'
                          : outOfStock
                            ? 'out'
                            : low
                              ? 'low'
                              : 'healthy'
                        const state = !variant.isActive
                          ? 'Inactive'
                          : outOfStock
                            ? 'Out of stock'
                            : low
                              ? 'Low stock'
                              : 'Healthy'

                        return (
                          <article className="catalog-variant" data-level={level} key={variant.id}>
                            <div className="catalog-variant-heading">
                              <div>
                                <h4>{variant.color}</h4>
                                <p>{variant.sku}</p>
                              </div>
                              <span className="catalog-state" data-level={level}>
                                {state}
                              </span>
                            </div>

                            <div className="catalog-variant-register">
                              <span aria-hidden="true" className="stock-register-line" />
                              <span>
                                {variant.isActive ? state : 'Hidden from shop and integrations'}
                              </span>
                              <strong className="tabular">
                                {variant.isActive
                                  ? `${variant.available} available`
                                  : 'Not for sale'}
                              </strong>
                            </div>

                            <VariantImageGallery
                              canManage={canCreate}
                              productName={product.name}
                              variant={variant}
                            />

                            <dl className="catalog-variant-facts">
                              <div>
                                <dt>On hand</dt>
                                <dd className="tabular">{variant.stock}</dd>
                              </div>
                              <div>
                                <dt>Reserved</dt>
                                <dd className="tabular">{variant.reserved}</dd>
                              </div>
                              <div>
                                <dt>Inbound</dt>
                                <dd className="tabular">{variant.inbound}</dd>
                              </div>
                              <div>
                                <dt>Reorder at</dt>
                                <dd className="tabular">{variant.reorderPoint}</dd>
                              </div>
                            </dl>

                            {(canStockIn || low || canCreate) && (
                              <div className="catalog-variant-actions">
                                {canStockIn && (
                                  <button
                                    className="secondary-button"
                                    onClick={() => onStockIn(product.id, variant.id)}
                                    type="button"
                                  >
                                    <PackageCheck aria-hidden="true" size={15} />
                                    Add stock
                                  </button>
                                )}
                                {low && (
                                  <button
                                    className="secondary-button"
                                    onClick={() => onReplenish(variant.sku)}
                                    type="button"
                                  >
                                    <ClipboardList aria-hidden="true" size={15} />
                                    Replenish
                                  </button>
                                )}
                                {canCreate && (
                                  <>
                                    <button
                                      className="secondary-button"
                                      onClick={() =>
                                        setEditingVariantId((current) =>
                                          current === variant.id ? '' : variant.id,
                                        )
                                      }
                                      type="button"
                                    >
                                      <Pencil aria-hidden="true" size={15} />
                                      {editingVariantId === variant.id ? 'Cancel edit' : 'Edit'}
                                    </button>
                                    <button
                                      className="secondary-button"
                                      disabled={pendingVariantId === variant.id}
                                      onClick={() =>
                                        setVariantActive(variant.id, !variant.isActive)
                                      }
                                      type="button"
                                    >
                                      {pendingVariantId === variant.id && (
                                        <LoaderCircle
                                          aria-hidden="true"
                                          className="animate-spin"
                                          size={15}
                                        />
                                      )}
                                      {pendingVariantId === variant.id
                                        ? 'Saving…'
                                        : variant.isActive
                                          ? 'Deactivate'
                                          : 'Activate'}
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                            {editingVariantId === variant.id && (
                              <VariantEditor
                                colors={data.colors}
                                onCancel={() => setEditingVariantId('')}
                                onSaved={(sku) => {
                                  setEditingVariantId('')
                                  setActionMessage(`${sku} was updated.`)
                                  router.refresh()
                                }}
                                sizeOptions={data.sizeOptions.filter(
                                  (option) =>
                                    option.id === variant.sizeOptionId ||
                                    sizeSystemsForCategory(product.category).includes(
                                      option.system as SizeSystem,
                                    ),
                                )}
                                variant={variant}
                              />
                            )}
                          </article>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="catalog-empty-variants">
                      No color SKUs yet. Add a size and color combination below.
                    </p>
                  )}
                </section>
              )
            })}
          </div>
        ) : (
          <p className="catalog-empty-variants">
            No variants yet. Add size and color combinations together.
          </p>
        )}
      </section>

      <div className="drawer-actions">
        {canDelete && (
          <button
            className="secondary-button catalog-delete-action"
            onClick={() => onDelete(product.id)}
            type="button"
          >
            <Trash2 aria-hidden="true" size={15} />
            Delete
          </button>
        )}
        {canCreate && (
          <>
            <button className="secondary-button" onClick={() => onEdit(product.id)} type="button">
              Edit details
            </button>
            <button
              className="primary-button"
              onClick={() => onAddVariants(product.id)}
              type="button"
            >
              <Plus aria-hidden="true" size={15} />
              Add variants
            </button>
          </>
        )}
      </div>
      <p className="catalog-stock-note">
        Stock changes stay in audited inventory workflows; catalog edits never change a balance.
      </p>
    </div>
  )
}

function VariantEditor({
  colors,
  onCancel,
  onSaved,
  sizeOptions,
  variant,
}: {
  colors: OperationsData['colors']
  onCancel: () => void
  onSaved: (sku: string) => void
  sizeOptions: OperationsData['sizeOptions']
  variant: OperationsData['variants'][number]
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const canEditSizeColor = variant.canEditSizeColor
  const colorListId = `variant-colors-${variant.id}`

  async function submit(formData: FormData) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-variant',
          variantId: variant.id,
          sizeOptionId: formData.get('sizeOptionId'),
          color: formData.get('color'),
          price: Number(formData.get('price')),
          cost: Number(formData.get('cost')),
          reorderPoint: Number(formData.get('reorderPoint')),
          safetyStock: Number(formData.get('safetyStock')),
        }),
      })
      const body = (await response.json()) as {
        error?: string
        result?: { sku?: string }
      }
      if (!response.ok) throw new Error(body.error ?? 'Unable to update this variant.')
      onSaved(body.result?.sku ?? variant.sku)
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Unable to update this variant.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      action={submit}
      aria-busy={pending}
      className="space-y-4 rounded-lg border border-slate-200 p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="form-label">Size</span>
          <select
            className="field"
            defaultValue={variant.sizeOptionId}
            disabled={!canEditSizeColor}
            name={canEditSizeColor ? 'sizeOptionId' : undefined}
          >
            {sizeOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name} · {sizeSystemLabel(option.system as SizeSystem)}
              </option>
            ))}
          </select>
          {!canEditSizeColor && (
            <input name="sizeOptionId" type="hidden" value={variant.sizeOptionId} />
          )}
        </label>
        <label>
          <span className="form-label">Color</span>
          <input
            className="field"
            defaultValue={variant.color}
            disabled={!canEditSizeColor}
            list={colorListId}
            name={canEditSizeColor ? 'color' : undefined}
            type="text"
          />
          {!canEditSizeColor && <input name="color" type="hidden" value={variant.color} />}
          <datalist id={colorListId}>
            {colors.map((color) => (
              <option key={color.id} value={color.name} />
            ))}
          </datalist>
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="form-label">Price</span>
          <input
            className="field"
            defaultValue={variant.price}
            min="0"
            name="price"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label>
          <span className="form-label">Cost</span>
          <input
            className="field"
            defaultValue={variant.cost}
            min="0"
            name="cost"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label>
          <span className="form-label">Reorder point</span>
          <input
            className="field"
            defaultValue={variant.reorderPoint}
            min="0"
            name="reorderPoint"
            required
            step="1"
            type="number"
          />
        </label>
        <label>
          <span className="form-label">Safety stock</span>
          <input
            className="field"
            defaultValue={variant.safetyStock}
            min="0"
            name="safetyStock"
            required
            step="1"
            type="number"
          />
        </label>
      </div>
      <p className="text-sm text-slate-500">
        {canEditSizeColor
          ? 'Size and color can change only before this variant has stock or transaction history.'
          : 'Size and color are locked by stock or transaction history. Price and stock thresholds remain editable.'}
        {canEditSizeColor && variant.images.length > 0
          ? ' Existing photos stay attached; update them separately if the color changes.'
          : ''}
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="drawer-actions">
        <button className="secondary-button" disabled={pending} onClick={onCancel} type="button">
          Cancel
        </button>
        <button className="primary-button" disabled={pending} type="submit">
          {pending && <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />}
          {pending ? 'Saving variant…' : 'Save variant'}
        </button>
      </div>
    </form>
  )
}

function VariantImageGallery({
  canManage,
  productName,
  variant,
}: {
  canManage: boolean
  productName: string
  variant: OperationsData['variants'][number]
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [removingImageId, setRemovingImageId] = useState('')
  const [replaceGallery, setReplaceGallery] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const imageLimit = replaceGallery ? 5 : 5 - variant.images.length
  const imageHeadingId = `variant-images-${variant.id}`
  const helpId = `variant-images-help-${variant.id}`

  async function submit(formData: FormData) {
    if (pending) return
    const files = formData
      .getAll('images')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0)
    if (!files.length) {
      setError('Choose at least one photo.')
      return
    }
    if (files.length > imageLimit) {
      setError(`Choose no more than ${imageLimit} photo${imageLimit === 1 ? '' : 's'}.`)
      return
    }
    if (
      files.some(
        (file) =>
          file.size > 5 * 1024 * 1024 ||
          !['image/jpeg', 'image/avif', 'image/png'].includes(file.type),
      )
    ) {
      setError('Use JPEG, AVIF, or PNG photos that are each 5 MB or smaller.')
      return
    }

    setPending(true)
    setError('')
    setMessage('')
    try {
      const imageForm = new FormData()
      imageForm.set('variantId', variant.id)
      imageForm.set('replaceGallery', String(replaceGallery))
      files.forEach((file) => imageForm.append('images', file))
      const response = await fetch('/api/app/variant-images', {
        method: 'POST',
        body: imageForm,
      })
      const body = (await response.json()) as {
        error?: string
        result?: { warning?: string }
      }
      if (!response.ok) throw new Error(body.error ?? 'Unable to save variant photos.')
      setMessage(
        `${replaceGallery ? 'Photos replaced' : 'Photos added'} for ${variant.sku}.${body.result?.warning ? ` ${body.result.warning}` : ''}`,
      )
      setReplaceGallery(false)
      router.refresh()
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Unable to save variant photos.',
      )
    } finally {
      setPending(false)
    }
  }

  async function removeImage(imageId: string) {
    if (pending) return
    setPending(true)
    setRemovingImageId(imageId)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/app/variant-images', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageId, variantId: variant.id }),
      })
      const body = (await response.json()) as {
        error?: string
        result?: { warning?: string }
      }
      if (!response.ok) throw new Error(body.error ?? 'Unable to remove this photo.')
      setMessage(
        `Photo removed from ${variant.sku}.${body.result?.warning ? ` ${body.result.warning}` : ''}`,
      )
      router.refresh()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove this photo.')
    } finally {
      setPending(false)
      setRemovingImageId('')
    }
  }

  return (
    <section aria-labelledby={imageHeadingId} className="variant-image-editor">
      <div className="product-photo-heading">
        <h5 id={imageHeadingId}>Variant photos</h5>
        <span>{variant.images.length} / 5</span>
      </div>
      {variant.images.length ? (
        <div
          aria-label={`${variant.images.length} photos for ${variant.sku}`}
          className="catalog-detail-photos"
        >
          {variant.images.map((image, index) => (
            <div className="variant-image-item" key={image.id}>
              <div className="catalog-detail-photo">
                <Image
                  alt={image.altText}
                  fill
                  loading="lazy"
                  sizes="(max-width: 640px) 25vw, 88px"
                  src={image.url}
                  unoptimized={!image.optimized}
                />
                <span>{index + 1}</span>
              </div>
              {canManage && (
                <button
                  aria-busy={removingImageId === image.id}
                  aria-label={`Remove ${image.altText} from ${variant.sku}`}
                  className="variant-image-remove"
                  disabled={pending}
                  onClick={() => removeImage(image.id)}
                  type="button"
                >
                  {removingImageId === image.id ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={12} />
                  ) : (
                    <Trash2 aria-hidden="true" size={12} />
                  )}
                  {removingImageId === image.id ? 'Removing…' : 'Remove'}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="product-photo-empty">No photos saved for this variant yet.</p>
      )}
      {canManage && (
        <>
          {variant.images.length > 0 && (
            <label className="variant-image-replace">
              <input
                checked={replaceGallery}
                onChange={(event) => setReplaceGallery(event.target.checked)}
                type="checkbox"
              />
              Replace this variant’s full gallery
            </label>
          )}
          <form action={submit} aria-busy={pending}>
            <label>
              <span className="form-label">
                {replaceGallery ? 'Replacement files' : 'Add image files'}
              </span>
              <input
                accept="image/jpeg,image/avif,image/png"
                aria-describedby={helpId}
                className="product-photo-input"
                disabled={!imageLimit || pending}
                multiple
                name="images"
                required={replaceGallery}
                type="file"
              />
            </label>
            <span className="product-photo-help" id={helpId}>
              {imageLimit
                ? `Select up to ${imageLimit} JPEG, AVIF, or PNG files · 5 MB each`
                : 'All five photo slots are in use. Replace this gallery to change its photos.'}
            </span>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="form-success" role="status">
                {message}
              </p>
            )}
            <button className="secondary-button" disabled={pending || !imageLimit} type="submit">
              {pending ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
              ) : null}
              {pending ? 'Saving photos…' : replaceGallery ? 'Replace photos' : 'Add photos'}
            </button>
          </form>
        </>
      )}
    </section>
  )
}
