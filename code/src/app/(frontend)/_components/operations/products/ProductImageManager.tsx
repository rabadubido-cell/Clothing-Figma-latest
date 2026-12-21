'use client'

import Image from 'next/image'
import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { RemoveImageModal } from './RemoveImageModal'

type Product = OperationsData['products'][number]

type Props = {
  canManage: boolean
  onComplete: (message: string) => void
  product: Product
}

type ImageResponse = {
  error?: string
}

export function ProductImageManager({ canManage, onComplete, product }: Props) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [activeId, setActiveId] = useState(product.images[0]?.id ?? '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null)
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set())
  const active = product.images.find((image) => image.id === activeId) ?? product.images[0]
  const removeTarget = product.images.find((image) => image.id === removeTargetId)
  const markImageFailed = (url: string) => setFailedImages((previous) => new Set(previous).add(url))

  useEffect(() => {
    if (!product.images.some((image) => image.id === activeId)) {
      setActiveId(product.images[0]?.id ?? '')
    }
  }, [activeId, product.images])

  async function upload(file: File) {
    setPending('upload')
    setError('')
    const form = new FormData()
    form.set('productId', product.id)
    form.set('alt', `${product.name} product image`)
    form.set('file', file)
    try {
      const response = await fetch('/api/app/product-images', { method: 'POST', body: form })
      const result = (await response.json()) as ImageResponse
      if (!response.ok) throw new Error(result.error ?? 'Unable to upload this image.')
      onComplete(`Image added to ${product.name}.`)
      router.refresh()
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload this image.')
    } finally {
      setPending('')
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function remove(imageId: string) {
    setPending(imageId)
    setError('')
    try {
      const response = await fetch('/api/app/product-images', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id, imageId }),
      })
      const result = (await response.json()) as ImageResponse
      if (!response.ok) throw new Error(result.error ?? 'Unable to remove this image.')
      onComplete(`Image removed from ${product.name}.`)
      router.refresh()
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Unable to remove this image.')
    } finally {
      setPending('')
    }
  }

  return (
    <div className="product-gallery">
      <div className="product-gallery-main">
        {active && !failedImages.has(active.url) ? (
          <Image
            alt={active.alt}
            className="object-cover"
            fill
            onError={() => markImageFailed(active.url)}
            sizes="(max-width: 1024px) 100vw, 42vw"
            src={active.url}
          />
        ) : (
          <div className="product-image-placeholder">
            <span>{product.name.slice(0, 2).toUpperCase()}</span>
            <small>{active ? 'Image unavailable' : 'No product photography'}</small>
          </div>
        )}
      </div>

      <div className="product-gallery-strip">
        {product.images.map((image) => (
          <div className="product-gallery-thumbnail-wrap" key={image.id}>
            <button
              aria-label={`Show ${image.alt}`}
              aria-pressed={active?.id === image.id}
              className="product-gallery-thumbnail"
              onClick={() => setActiveId(image.id)}
              type="button"
            >
              {failedImages.has(image.url) ? (
                <span className="grid size-full place-items-center text-sm text-slate-600">—</span>
              ) : (
                <Image alt="" className="object-cover" fill onError={() => markImageFailed(image.url)} sizes="72px" src={image.url} />
              )}
            </button>
            {canManage && (
              <button
                aria-haspopup="dialog"
                aria-label={`Remove ${image.alt}`}
                className="product-image-remove"
                disabled={Boolean(pending)}
                onClick={() => setRemoveTargetId(image.id)}
                type="button"
              >
                {pending === image.id ? (
                  <LoaderCircle className="animate-spin" size={12} />
                ) : (
                  <Trash2 size={12} />
                )}
              </button>
            )}
          </div>
        ))}
        {canManage && product.images.length < 8 && (
          <>
            <input
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void upload(file)
              }}
              ref={inputRef}
              type="file"
            />
            <button
              className="product-image-add"
              disabled={Boolean(pending)}
              onClick={() => inputRef.current?.click()}
              type="button"
            >
              {pending === 'upload' ? (
                <LoaderCircle className="animate-spin" size={18} />
              ) : (
                <ImagePlus size={18} />
              )}
              <span>Add image</span>
            </button>
          </>
        )}
      </div>
      {error && <p className="form-error">{error}</p>}
      {canManage && (
        <p className="mt-3 text-xs leading-5 text-slate-500">
          JPG, PNG, WebP, or another image format up to 8 MB. The first image is the card cover.
        </p>
      )}
      {canManage && removeTarget && (
        <RemoveImageModal

          productName={product.name}
          onClose={() => setRemoveTargetId(null)}
          onConfirm={() => {
            setRemoveTargetId(null)
            void remove(removeTarget.id)
          }}

        />
      )}
    </div>
  )
}
