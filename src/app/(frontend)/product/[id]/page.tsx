import { getStorefrontProduct } from '@/backend/storefront/data'

type Variant = {
  id: string
  sku: string
  price: number
  available: number
  color: string
  size: string
  sizeSystem: string
  equivalents: Record<string, string>
}

type Product = {
  id: string
  name: string
  category: string
  audience: string | null
  description: string
  variants: Variant[]
}

export default async function ProductDetailPage({ productId }: { productId: string }) {
  const product = await getStorefrontProduct(productId)

  const firstVariant = product.variants[0]
  const totalStock = product.variants.reduce((sum, v) => sum + v.available, 0)

  return (
    <section className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">{product.name}</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <p className="text-sm text-muted-foreground">SKU</p>
          <p className="font-medium">{firstVariant?.sku ?? '—'}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Category</p>
          <p className="font-medium">{product.category}</p>
        </div>
      </div>

      <div className="mt-6">
        <p className="text-sm text-muted-foreground">Description</p>
        <p>{product.description || '—'}</p>
      </div>

      <div className="mt-6">
        <p className="text-sm text-muted-foreground">Current Stock</p>
        <p className="font-medium">{totalStock}</p>
      </div>

      <div className="mt-8">
        <a
          href="/"
          className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium shadow-sm hover:bg-gray-50"
        >
          ← Back to shop
        </a>
      </div>
    </section>
  )
}