'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon, X } from 'lucide-react'
import type { StoreProduct, StoreVariant } from '@/backend/storefront/data'
import {
  displayedSize,
  isSizeSystem,
  sizeSystemLabel,
  type SizeSystem,
} from '@/domain/catalog/sizing'

const money = (price: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(price)

export function QuickViewDialog({
  product,
  onClose,
  onAdd,
}: {
  product: StoreProduct
  onClose: () => void
  onAdd: (variant: StoreVariant, sizeSystem: SizeSystem) => boolean
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const initialVariant =
    product.variants.find((variant) => variant.available > 0) ?? product.variants[0]
  const [sizeId, setSizeId] = useState(initialVariant?.productSizeId ?? '')
  const [colorValue, setColorValue] = useState(initialVariant?.color ?? '')
  const [added, setAdded] = useState(false)
  const sizes = [
    ...new Map(
      product.variants.map((variant) => [
        variant.productSizeId,
        {
          id: variant.productSizeId,
          size: variant.size,
          sizeSystem: variant.sizeSystem,
          equivalents: variant.equivalents,
        },
      ]),
    ).values(),
  ]
  const sizeVariants = product.variants.filter((variant) => variant.productSizeId === sizeId)
  const colors = [...new Set(sizeVariants.map((variant) => variant.color))]
  const color =
    colors.includes(colorValue)
      ? colorValue
      : (colors.find((item) => sizeVariants.find((variant) => variant.color === item)?.available) ??
        '')
  const variant = sizeVariants.find((item) => item.color === color)
  const image = variant?.images[0] ?? product.variants.flatMap((item) => item.images)[0]
  const size = sizes.find((item) => item.id === sizeId)
  const sizeSystem = isSizeSystem(variant?.sizeSystem)
    ? variant.sizeSystem
    : isSizeSystem(size?.sizeSystem)
      ? size.sizeSystem
      : 'apparel_alpha'
  const displayed = size
    ? displayedSize(size.size, sizeSystem, size.equivalents, sizeSystem)
    : null

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
    }
  }, [])

  function chooseSize(nextSizeId: string) {
    setSizeId(nextSizeId)
    const nextColor = product.variants.find(
      (item) => item.productSizeId === nextSizeId && item.available > 0,
    )?.color
    setColorValue(nextColor ?? '')
    setAdded(false)
  }

  function addToBag() {
    if (!variant || variant.available < 1) return
    if (onAdd(variant, sizeSystem)) setAdded(true)
  }

  return (
    <dialog
      aria-labelledby="quick-view-title"
      className="store-quick-dialog"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      ref={dialogRef}
    >
      <button
        aria-label="Close quick view"
        className="store-quick-close"
        onClick={onClose}
        type="button"
      >
        <X aria-hidden="true" size={18} />
      </button>
      <div className="store-quick-layout">
        <div className="store-quick-photo">
          {image ? (
            <Image
              alt={image.altText}
              fill
              sizes="(max-width: 700px) 90vw, 46vw"
              src={image.url}
              unoptimized={!image.optimized}
            />
          ) : (
            <div className="store-image-placeholder">
              <ImageIcon aria-hidden="true" size={23} strokeWidth={1.4} />
              <strong>Product photo coming soon</strong>
              <span>No photo added yet</span>
            </div>
          )}
        </div>
        <div className="store-quick-details">
          <p className="store-product-number">{product.category.toUpperCase()}</p>
          <h2 id="quick-view-title">{product.name}</h2>
          <p className="store-product-description">
            {product.description || 'Product details have not been added yet.'}
          </p>
          <p className="store-price">{variant ? money(variant.price) : 'Unavailable'}</p>
          <label className="store-quick-select">
            <span>Size</span>
            <select
              aria-label="Choose size"
              disabled={!sizes.length}
              onChange={(event) => chooseSize(event.target.value)}
              value={sizeId}
            >
              {sizes.map((item) => {
                const available = product.variants.some(
                  (entry) => entry.productSizeId === item.id && entry.available > 0,
                )
                const system = isSizeSystem(item.sizeSystem)
                  ? item.sizeSystem
                  : 'apparel_alpha'
                const label = displayedSize(item.size, system, item.equivalents, system)
                return (
                  <option disabled={!available} key={item.id} value={item.id}>
                    {label.label}
                    {system !== 'one_size' ? ` · ${sizeSystemLabel(system)}` : ''}
                    {!available ? ' · Out of stock' : ''}
                  </option>
                )
              })}
            </select>
          </label>
          <label className="store-quick-select">
            <span>Color</span>
            <select
              aria-label="Choose color"
              disabled={!colors.length}
              onChange={(event) => {
                setColorValue(event.target.value)
                setAdded(false)
              }}
              value={color}
            >
              {colors.map((item) => {
                const available = sizeVariants.find((entry) => entry.color === item)?.available
                return (
                  <option disabled={!available} key={item} value={item}>
                    {item}
                    {!available ? ' · Out of stock' : ''}
                  </option>
                )
              })}
            </select>
          </label>
          <p aria-live="polite" className="store-availability">
            {variant
              ? variant.available > 0
                ? `${variant.available} available in ${displayed?.label ?? variant.size}`
                : 'Out of stock in this size and color'
              : 'No available size and color combination'}
          </p>
          <button
            className="store-add-button"
            disabled={!variant || variant.available < 1}
            onClick={addToBag}
            type="button"
          >
            {added ? 'Added to bag' : 'Add to bag'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
