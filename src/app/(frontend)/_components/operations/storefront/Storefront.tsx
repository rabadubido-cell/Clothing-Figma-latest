'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  Heart,
  Image as ImageIcon,
  LoaderCircle,
  ShoppingBag,
} from 'lucide-react'
import type { StoreProduct, StoreVariant } from '@/backend/storefront/data'
import {
  displayedSize,
  isSizeSystem,
  sizeSystemLabel,
  sizeSystemsForCategory,
  type SizeSystem,
} from '@/domain/catalog/sizing'
import { QuickViewDialog } from './QuickViewDialog'
import { StoreThemeToggle } from './StoreThemeToggle'

type BagItem = { variantId: string; quantity: number; sizeSystem?: SizeSystem }
const BAG_KEY = 'threadline-customer-bag'
const money = (price: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(price)

type StorefrontProps = {
  products: StoreProduct[]
  isHome?: boolean
}

export function Storefront({ products, isHome = false }: StorefrontProps) {
  const firstProduct =
    products.find((item) => item.variants.some((variant) => variant.available > 0)) ?? products[0]
  const firstVariant =
    firstProduct?.variants.find((variant) => variant.available > 0) ?? firstProduct?.variants[0]
  const [selectedId, setSelectedId] = useState(firstProduct?.id ?? '')
  const [selectedColor, setSelectedColor] = useState(firstVariant?.color ?? '')
  const [selectedSizeId, setSelectedSizeId] = useState(firstVariant?.productSizeId ?? '')
  const [selectedSizeSystem, setSelectedSizeSystem] = useState<SizeSystem>(
    (firstVariant?.sizeSystem as SizeSystem) ?? 'apparel_alpha',
  )
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [audienceFilter, setAudienceFilter] = useState('all')
  const [colorFilter, setColorFilter] = useState('all')
  const [imageIndex, setImageIndex] = useState(0)
  const [bagCount, setBagCount] = useState(0)
  const [added, setAdded] = useState(false)
  const [bagError, setBagError] = useState('')
  const [wishlistIds, setWishlistIds] = useState<string[]>([])
  const [isVerifiedCustomer, setIsVerifiedCustomer] = useState(false)
  const [wishlistPending, setWishlistPending] = useState(false)
  const [wishlistError, setWishlistError] = useState('')
  const [quickViewProduct, setQuickViewProduct] = useState<StoreProduct | null>(null)
  const categories = [
    ...products.reduce((items, item) => {
      const current = items.get(item.category) ?? { name: item.category, count: 0 }
      current.count += 1
      items.set(item.category, current)
      return items
    }, new Map<string, { name: string; count: number }>()),
  ]
    .map(([, category]) => category)
    .sort((left, right) => left.name.localeCompare(right.name))
  const audiences = [
    ...new Set(
      products
        .map((item) => item.audience)
        .filter((audience): audience is string => Boolean(audience)),
    ),
  ].sort()
  const colorOptions = [
    ...new Set(
      products.flatMap((item) =>
        item.variants.filter((variant) => variant.available > 0).map((variant) => variant.color),
      ),
    ),
  ].sort((left, right) => left.localeCompare(right))
  const filteredProducts = products.filter(
    (item) =>
      (categoryFilter === 'all' || item.category === categoryFilter) &&
      (audienceFilter === 'all' || item.audience === audienceFilter) &&
      (colorFilter === 'all' ||
        item.variants.some((variant) => variant.color === colorFilter && variant.available > 0)),
  )
  const product =
    filteredProducts.find((item) => item.id === selectedId) ?? filteredProducts[0] ?? null
  const sizeGroups = product
    ? [
        ...new Map(
          product.variants.map((item) => [
            item.productSizeId,
            {
              id: item.productSizeId,
              size: item.size,
              sizeSystem: item.sizeSystem,
              equivalents: item.equivalents,
            },
          ]),
        ).values(),
      ]
    : []
  const hasStandardSize = sizeGroups.some((group) => group.sizeSystem !== 'one_size')
  const sizeSystems = sizeSystemsForCategory(product?.category ?? '').filter(
    (system) => system !== 'one_size' || !hasStandardSize,
  )
  const sizeSystem = sizeSystems.includes(selectedSizeSystem)
    ? selectedSizeSystem
    : ((sizeGroups[0]?.sizeSystem as SizeSystem | undefined) ?? 'apparel_alpha')
  const sizes = sizeGroups.map((group) => ({
    ...group,
    displayed: displayedSize(
      group.size,
      group.sizeSystem as SizeSystem,
      group.equivalents,
      sizeSystem,
    ),
  }))
  const size = sizes.find((group) => group.id === selectedSizeId) ?? sizes[0]
  const sizeVariants = product?.variants.filter((item) => item.productSizeId === size?.id) ?? []
  const colors = [...new Set(sizeVariants.map((item) => item.color))]
  const color = colors.includes(selectedColor)
    ? selectedColor
    : (colors.find((item) => sizeVariants.find((entry) => entry.color === item)?.available) ??
      colors[0] ??
      '')
  const variant = sizeVariants.find((item) => item.color === color)
  const images = variant?.images ?? []
  const selectedImage = images.length ? images[imageIndex % images.length] : undefined

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(BAG_KEY)
      const items = saved ? (JSON.parse(saved) as BagItem[]) : []
      if (Array.isArray(items)) {
        setBagCount(
          items.reduce(
            (total, item) =>
              total +
              (item &&
              typeof item.variantId === 'string' &&
              Number.isInteger(item.quantity) &&
              item.quantity > 0 &&
              (item.sizeSystem === undefined || isSizeSystem(item.sizeSystem))
                ? item.quantity
                : 0),
            0,
          ),
        )
      }
    } catch (error) {
      if (!(error instanceof DOMException) && !(error instanceof SyntaxError)) throw error
      setBagError('Your bag could not be loaded in this browser session.')
    }
  }, [])

  useEffect(() => {
    const syncLocation = () => {
      const params = new URLSearchParams(window.location.search)
      const requestedCategory = params.get('category') ?? ''
      const requestedProduct = params.get('product') ?? ''
      setCategoryFilter(
        products.some((item) => item.category === requestedCategory) ? requestedCategory : 'all',
      )
      setSelectedId(
        products.some((item) => item.id === requestedProduct)
          ? requestedProduct
          : (firstProduct?.id ?? ''),
      )
      setImageIndex(0)
    }

    syncLocation()
    window.addEventListener('popstate', syncLocation)
    return () => window.removeEventListener('popstate', syncLocation)
  }, [products])

  useEffect(() => {
    let active = true
    async function loadWishlist() {
      try {
        const response = await fetch('/api/customer/wishlist')
        const result = (await response.json()) as {
          result?: { verified?: boolean; productIds?: string[] }
          error?: string
        }
        if (!response.ok) throw new Error(result.error ?? 'Unable to load your wishlist.')
        if (active && result.result?.verified) {
          setIsVerifiedCustomer(true)
          setWishlistIds(result.result.productIds ?? [])
        }
      } catch (error) {
        if (active) {
          setWishlistError(error instanceof Error ? error.message : 'Unable to load your wishlist.')
        }
      }
    }
    void loadWishlist()
    return () => {
      active = false
    }
  }, [])

  function chooseProduct(next: StoreProduct) {
    setSelectedId(next.id)
    const nextSize =
      [...new Map(next.variants.map((item) => [item.productSizeId, item])).values()].find((size) =>
        next.variants.some(
          (variant) => variant.productSizeId === size.productSizeId && variant.available > 0,
        ),
      ) ?? next.variants[0]
    const nextSystems = sizeSystemsForCategory(next.category)
    const requestedRegion = selectedSizeSystem.split('_').pop()
    const matchingSystem =
      nextSystems.find((system) => system === selectedSizeSystem) ??
      nextSystems.find((system) => system.endsWith(`_${requestedRegion}`))
    setSelectedSizeSystem(
      matchingSystem ?? (nextSize?.sizeSystem as SizeSystem | undefined) ?? 'apparel_alpha',
    )
    setSelectedSizeId(nextSize?.productSizeId ?? '')
    setSelectedColor(
      next.variants.find(
        (item) => item.productSizeId === nextSize?.productSizeId && item.available > 0,
      )?.color ??
        next.variants.find((item) => item.productSizeId === nextSize?.productSizeId)?.color ??
        '',
    )
    setImageIndex(0)
    setAdded(false)
  }

  function addToBag() {
    if (!variant || variant.available < 1) return
    addVariantToBag(variant, sizeSystem)
  }

  function addVariantToBag(chosenVariant: StoreVariant, chosenSizeSystem: SizeSystem) {
    if (chosenVariant.available < 1) return false
    let bag: BagItem[] = []
    try {
      const saved = window.localStorage.getItem(BAG_KEY)
      const parsed = saved ? (JSON.parse(saved) as BagItem[]) : []
      bag = Array.isArray(parsed)
        ? parsed.filter(
            (item) =>
              item &&
              typeof item.variantId === 'string' &&
              Number.isInteger(item.quantity) &&
              item.quantity > 0 &&
              (item.sizeSystem === undefined || isSizeSystem(item.sizeSystem)),
          )
        : []
      const current = bag.find((item) => item.variantId === chosenVariant.id)
      const sizeSelection = displayedSize(
        chosenVariant.size,
        chosenVariant.sizeSystem as SizeSystem,
        chosenVariant.equivalents,
        chosenSizeSystem,
      )
      if (current) {
        current.quantity = Math.min(current.quantity + 1, chosenVariant.available)
        current.sizeSystem = sizeSelection.system
      } else {
        bag.push({
          variantId: chosenVariant.id,
          quantity: 1,
          sizeSystem: sizeSelection.system,
        })
      }
      window.localStorage.setItem(BAG_KEY, JSON.stringify(bag))
      setBagError('')
    } catch (error) {
      if (error instanceof DOMException || error instanceof SyntaxError) {
        setBagError('Unable to save your bag. Check browser storage and try again.')
        return false
      }
      throw error
    }
    setBagCount(bag.reduce((sum, item) => sum + item.quantity, 0))
    setAdded(true)
    window.setTimeout(() => setAdded(false), 1800)
    return true
  }

  async function toggleWishlist(productId: string) {
    if (!isVerifiedCustomer || wishlistPending) return
    const saved = wishlistIds.includes(productId)
    setWishlistPending(true)
    setWishlistError('')
    try {
      const response = await fetch('/api/customer/wishlist', {
        method: saved ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update your wishlist.')
      setWishlistIds((current) =>
        saved ? current.filter((id) => id !== productId) : [...current, productId],
      )
    } catch (error) {
      setWishlistError(error instanceof Error ? error.message : 'Unable to update your wishlist.')
    } finally {
      setWishlistPending(false)
    }
  }

  return (
    <div className="storefront">
      <header className="store-header">
        <Link aria-label="Threadline home" className="store-wordmark" href="/e-com">
          THREADLINE
        </Link>
        <nav aria-label="Store navigation" className="store-nav">
          <Link aria-current={!isHome ? 'page' : undefined} href="/e-com/shop">
            Shop
          </Link>
          <Link href="/e-com/shop#about">About</Link>
          <Link href="/e-com/account">Account</Link>
        </nav>
        <div className="store-header-actions">
          <StoreThemeToggle />
          <Link
            aria-label={`Shopping bag, ${bagCount} items`}
            className="store-bag"
            href="/e-com/checkout"
          >
            <ShoppingBag aria-hidden="true" size={15} />
            Bag <span>{bagCount}</span>
          </Link>
        </div>
      </header>

      <main className="store-main">
        {bagError && (
          <p className="store-form-error" role="alert">
            {bagError}
          </p>
        )}
        <div className="store-heading">
          <h1>{isHome ? 'Explore the collection.' : 'Shop all styles'}</h1>
          <div className="store-heading-detail">
            <p>
              {isHome
                ? 'Browse the categories and styles currently listed in the catalog.'
                : 'Choose a style, then find its available color and size.'}
            </p>
            <span>
              {isHome ? products.length : filteredProducts.length}{' '}
              {(isHome ? products.length : filteredProducts.length) === 1 ? 'style' : 'styles'}
            </span>
          </div>
          {isHome && (
            <Link className="store-heading-action" href="/e-com/shop">
              Shop all styles <ArrowRight aria-hidden="true" size={16} />
            </Link>
          )}
        </div>

        {isHome && categories.length > 0 && (
          <section aria-labelledby="store-category-title" className="store-home-categories">
            <h2 id="store-category-title">Browse by category</h2>
            <div className="store-category-index">
              {categories.map((category) => (
                <Link
                  className="store-category-link"
                  href={`/e-com/shop?category=${encodeURIComponent(category.name)}`}
                  key={category.name}
                >
                  <strong>{category.name}</strong>
                  <span>
                    {category.count} {category.count === 1 ? 'style' : 'styles'}
                  </span>
                  <ArrowRight aria-hidden="true" size={16} />
                </Link>
              ))}
            </div>
          </section>
        )}

        {!isHome && products.length > 0 && (
          <div aria-label="Filter styles" className="store-catalog-filters">
            <label>
              <span>Category</span>
              <select
                onChange={(event) => setCategoryFilter(event.target.value)}
                value={categoryFilter}
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category.name} value={category.name}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            {audiences.length > 0 && (
              <label>
                <span>Audience</span>
                <select
                  onChange={(event) => setAudienceFilter(event.target.value)}
                  value={audienceFilter}
                >
                  <option value="all">All audiences</option>
                  {audiences.map((audience) => (
                    <option key={audience} value={audience}>
                      {audience.charAt(0).toUpperCase() + audience.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {colorOptions.length > 0 && (
              <label>
                <span>Available color</span>
                <select
                  onChange={(event) => setColorFilter(event.target.value)}
                  value={colorFilter}
                >
                  <option value="all">All colors</option>
                  {colorOptions.map((colorName) => (
                    <option key={colorName} value={colorName}>
                      {colorName}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {product ? (
          <div className="store-layout">
            <aside aria-label="Style run" className="store-style-index">
              <h2 className="store-style-index-title">Styles</h2>
              <div className="store-style-list">
                {filteredProducts.map((item, index) => {
                  const thumbnail = item.variants.find((entry) => entry.images.length)?.images[0]
                  return (
                    <div
                      className="store-style-row"
                      data-selected={item.id === product.id}
                      key={item.id}
                    >
                      <button
                        aria-current={item.id === product.id ? 'true' : undefined}
                        className="store-style-option"
                        data-selected={item.id === product.id}
                        onClick={() => chooseProduct(item)}
                        type="button"
                      >
                        <span aria-hidden="true" className="store-style-thumb">
                          {thumbnail ? (
                            <Image
                              alt=""
                              fill
                              loading="lazy"
                              sizes="(max-width: 800px) 48px, 56px"
                              src={thumbnail.url}
                              unoptimized={!thumbnail.optimized}
                            />
                          ) : (
                            <ImageIcon size={16} strokeWidth={1.5} />
                          )}
                        </span>
                        <span className="store-style-copy">
                          <span>{item.category}</span>
                          <strong>{item.name}</strong>
                        </span>
                        <small>{String(index + 1).padStart(2, '0')}</small>
                      </button>
                      <button
                        aria-label={`Quick view ${item.name}`}
                        className="store-quick-trigger"
                        onClick={() => setQuickViewProduct(item)}
                        type="button"
                      >
                        <Eye aria-hidden="true" size={15} />
                      </button>
                    </div>
                  )
                })}
              </div>
            </aside>

            <section aria-label={`${product.name} product images`} className="store-product-stage">
              {selectedImage ? (
                <div className="store-gallery">
                  <div className="store-image-wrap">
                    <Image
                      alt={selectedImage.altText}
                      className="store-product-image"
                      fill
                      priority
                      sizes="(max-width: 800px) 88vw, (max-width: 1200px) 58vw, 48vw"
                      src={selectedImage.url}
                      unoptimized={!selectedImage.optimized}
                    />
                    {images.length > 1 && (
                      <div className="store-image-controls">
                        <button
                          aria-label="Previous product image"
                          onClick={() =>
                            setImageIndex(
                              (current) => (current - 1 + images.length) % images.length,
                            )
                          }
                          type="button"
                        >
                          <ArrowLeft aria-hidden="true" size={17} />
                        </button>
                        <span>
                          {imageIndex + 1} / {images.length}
                        </span>
                        <button
                          aria-label="Next product image"
                          onClick={() => setImageIndex((current) => (current + 1) % images.length)}
                          type="button"
                        >
                          <ArrowRight aria-hidden="true" size={17} />
                        </button>
                      </div>
                    )}
                  </div>
                  {images.length > 1 && (
                    <div aria-label="Choose a product photo" className="store-gallery-thumbnails">
                      {images.map((image, index) => (
                        <button
                          aria-label={`Show product photo ${index + 1}: ${image.altText}`}
                          aria-pressed={imageIndex === index}
                          className="store-gallery-thumbnail"
                          data-selected={imageIndex === index}
                          key={`${image.url}-${index}`}
                          onClick={() => setImageIndex(index)}
                          type="button"
                        >
                          <Image
                            alt=""
                            fill
                            loading="lazy"
                            sizes="64px"
                            src={image.url}
                            unoptimized={!image.optimized}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="store-image-placeholder">
                  <ImageIcon aria-hidden="true" size={23} strokeWidth={1.4} />
                  <strong>Product photo coming soon</strong>
                  <span>No photo added yet</span>
                </div>
              )}
              <p className="store-stage-index">
                {String(products.findIndex((item) => item.id === product.id) + 1).padStart(2, '0')}
                {' / '}
                {String(products.length).padStart(2, '0')} · {product.category.toUpperCase()}
              </p>
            </section>

            <section aria-label="Purchase details" className="store-buy-rail">
              <p className="store-product-number">
                {String(products.findIndex((item) => item.id === product.id) + 1).padStart(2, '0')}
                {' — '}
                {product.category.toUpperCase()}
              </p>
              <h2>{product.name}</h2>
              <p className="store-product-description">
                {product.description || 'Product details have not been added yet.'}
              </p>
              <p className="store-price">{variant ? money(variant.price) : 'Unavailable'}</p>
              {isVerifiedCustomer ? (
                <button
                  aria-busy={wishlistPending}
                  aria-pressed={wishlistIds.includes(product.id)}
                  className="store-wishlist-button"
                  disabled={wishlistPending}
                  onClick={() => toggleWishlist(product.id)}
                  type="button"
                >
                  {wishlistPending ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
                  ) : (
                    <Heart
                      aria-hidden="true"
                      fill={wishlistIds.includes(product.id) ? 'currentColor' : 'none'}
                      size={16}
                    />
                  )}
                  {wishlistPending
                    ? 'Saving…'
                    : wishlistIds.includes(product.id)
                      ? 'Saved to wishlist'
                      : 'Save to wishlist'}
                </button>
              ) : (
                <Link className="store-save-link" href="/login?next=/e-com/shop">
                  Sign in to save this style
                </Link>
              )}
              {wishlistError && (
                <p className="store-form-error" role="alert">
                  {wishlistError}
                </p>
              )}

              {sizeGroups.some((group) => group.sizeSystem !== 'one_size') &&
                sizeSystems.length > 1 && (
                  <label className="store-size-system">
                    <span>SIZE SYSTEM</span>
                    <select
                      onChange={(event) => {
                        if (isSizeSystem(event.target.value)) {
                          setSelectedSizeSystem(event.target.value)
                        }
                      }}
                      value={sizeSystem}
                    >
                      {sizeSystems.map((system) => (
                        <option key={system} value={system}>
                          {sizeSystemLabel(system)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

              {sizes.length > 0 && (
                <fieldset className="store-choice-group">
                  <legend>SIZE</legend>
                  <div className="store-choice-list">
                    {sizes.map((item) => (
                      <button
                        aria-pressed={size?.id === item.id}
                        className="store-size-choice"
                        data-selected={size?.id === item.id}
                        disabled={
                          !product?.variants.some(
                            (entry) => entry.productSizeId === item.id && entry.available > 0,
                          )
                        }
                        key={item.id}
                        onClick={() => {
                          setSelectedSizeId(item.id)
                          setSelectedColor(
                            product?.variants.find(
                              (entry) => entry.productSizeId === item.id && entry.available > 0,
                            )?.color ??
                              product?.variants.find((entry) => entry.productSizeId === item.id)
                                ?.color ??
                              '',
                          )
                          setImageIndex(0)
                        }}
                        type="button"
                      >
                        {item.displayed.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}

              {colors.length > 0 && (
                <fieldset className="store-choice-group">
                  <legend>COLOR</legend>
                  <div className="store-choice-list">
                    {colors.map((item) => {
                      const choice = sizeVariants.find((entry) => entry.color === item)
                      return (
                        <button
                          aria-pressed={color === item}
                          className="store-choice"
                          data-selected={color === item}
                          disabled={!choice || choice.available < 1}
                          key={item}
                          onClick={() => {
                            setSelectedColor(item)
                            setImageIndex(0)
                          }}
                          type="button"
                        >
                          {item}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              )}

              <button
                className="store-add-button"
                disabled={!variant || variant.available < 1}
                onClick={addToBag}
                type="button"
              >
                {added ? 'Added to bag' : 'Add to bag'}
              </button>
              <p className="store-availability">
                <span aria-hidden="true" />
                {variant
                  ? variant.available > 0
                    ? `${variant.available} available in ${size?.displayed.label ?? variant.size}${
                        size?.displayed.system !== 'one_size'
                          ? ` · ${sizeSystemLabel(size?.displayed.system ?? (variant.sizeSystem as SizeSystem))}`
                          : ''
                      }`
                    : 'Out of stock in this size'
                  : 'Choose an available size'}
              </p>
              {!products.some((item) => item.variants.some((entry) => entry.available > 0)) && (
                <p className="store-empty-note">There are no in-stock styles right now.</p>
              )}
            </section>
          </div>
        ) : (
          <section className="store-empty">
            <h2>{products.length ? 'No styles match these filters' : 'No styles available yet'}</h2>
            <p>
              {products.length
                ? 'Clear a filter to see styles in the catalog.'
                : 'The shop catalog will appear here when products are added.'}
            </p>
          </section>
        )}
      </main>
      <section aria-labelledby="store-about-title" className="store-about" id="about">
        <h2 id="store-about-title">About Threadline</h2>
        <p>
          Threadline’s online catalog brings together the clothing styles currently listed in the
          shop. Browse by category, then check the sizes, colors, and product details provided for
          each style.
        </p>
        <p>Product photos appear when they have been added to the catalog.</p>
      </section>
      <footer className="store-footer">
        <span>THREADLINE</span>
        <span>Prices are shown in Philippine pesos.</span>
      </footer>
      {quickViewProduct && (
        <QuickViewDialog
          key={quickViewProduct.id}
          onAdd={addVariantToBag}
          onClose={() => setQuickViewProduct(null)}
          product={quickViewProduct}
        />
      )}
    </div>
  )
}
