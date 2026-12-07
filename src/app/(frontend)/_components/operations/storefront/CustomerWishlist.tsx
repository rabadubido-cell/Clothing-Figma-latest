'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Heart, Image as ImageIcon, LoaderCircle } from 'lucide-react'
import type { StoreProduct } from '@/backend/storefront/data'
import { StoreThemeToggle } from './StoreThemeToggle'

export function CustomerWishlist({ products }: { products: StoreProduct[] }) {
  const router = useRouter()
  const [items, setItems] = useState(products)
  const [pendingId, setPendingId] = useState('')
  const [error, setError] = useState('')

  async function remove(productId: string) {
    if (pendingId) return
    setPendingId(productId)
    setError('')
    try {
      const response = await fetch('/api/customer/wishlist', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update your wishlist.')
      setItems((current) => current.filter((product) => product.id !== productId))
      router.refresh()
    } catch (removeError) {
      setError(
        removeError instanceof Error ? removeError.message : 'Unable to update your wishlist.',
      )
    } finally {
      setPendingId('')
    }
  }

  return (
    <div className="storefront">
      <header className="store-header">
        <Link aria-label="Threadline home" className="store-wordmark" href="/e-com">
          THREADLINE
        </Link>
        <nav aria-label="Store navigation" className="store-nav">
          <Link href="/e-com/shop">Shop</Link>
          <Link href="/e-com/shop#about">About</Link>
          <Link href="/e-com/account">Account</Link>
        </nav>
        <div className="store-header-actions">
          <StoreThemeToggle />
          <Link className="store-bag" href="/e-com/checkout">
            Bag
          </Link>
        </div>
      </header>
      <main className="store-account-main">
        <div className="store-account-heading">
          <div>
            <h1>Saved styles</h1>
            <p>Your wishlist is saved to your verified Threadline account.</p>
          </div>
          <Link className="store-outline-button" href="/e-com/shop">
            Shop all styles
          </Link>
        </div>
        {error && (
          <p className="store-form-error" role="alert">
            {error}
          </p>
        )}
        {items.length ? (
          <div className="store-wishlist-list">
            {items.map((product) => {
              const photo = product.variants.flatMap((variant) => variant.images)[0]
              const price = product.variants.find((variant) => variant.available > 0)?.price
              return (
                <article className="store-wishlist-item" key={product.id}>
                  <div className="store-wishlist-photo">
                    {photo ? (
                      <Image
                        alt={photo.altText}
                        fill
                        sizes="(max-width: 600px) 34vw, 180px"
                        src={photo.url}
                        unoptimized={!photo.optimized}
                      />
                    ) : (
                      <ImageIcon aria-hidden="true" size={21} strokeWidth={1.4} />
                    )}
                  </div>
                  <div className="store-wishlist-details">
                    <span>{product.category}</span>
                    <h2>{product.name}</h2>
                    <p>
                      {price !== undefined
                        ? `From ${new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(price)}`
                        : 'Unavailable'}
                    </p>
                    <Link
                      className="store-text-link"
                      href={`/e-com/shop?product=${encodeURIComponent(product.id)}`}
                    >
                      View style
                    </Link>
                  </div>
                  <button
                    aria-label={`Remove ${product.name} from saved styles`}
                    className="store-wishlist-remove"
                    disabled={pendingId === product.id}
                    onClick={() => remove(product.id)}
                    type="button"
                  >
                    {pendingId === product.id ? (
                      <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
                    ) : (
                      <Heart aria-hidden="true" size={17} />
                    )}
                    Remove
                  </button>
                </article>
              )
            })}
          </div>
        ) : (
          <section className="store-account-empty">
            <Heart aria-hidden="true" size={22} />
            <strong>No saved styles yet</strong>
            <span>Save a style from the shop and it will appear here.</span>
            <Link className="store-text-link" href="/e-com/shop">
              Browse the catalog
            </Link>
          </section>
        )}
      </main>
    </div>
  )
}
