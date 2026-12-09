import { redirect } from 'next/navigation'
import {
  getCurrentCustomer,
  getCustomerWishlistProductIds,
  getStorefrontCatalog,
} from '@/backend/storefront/data'
import { CustomerWishlist } from '../../../_components/operations/storefront/CustomerWishlist'

export default async function CustomerWishlistPage() {
  const customer = await getCurrentCustomer()
  if (!customer) redirect('/login?next=/e-com/account/wishlist')
  const [products, productIds] = await Promise.all([
    getStorefrontCatalog(),
    getCustomerWishlistProductIds(customer.authId),
  ])
  const byId = new Map(products.map((product) => [product.id, product]))
  const wishlist = productIds
    .map((productId) => byId.get(productId))
    .filter((product): product is NonNullable<typeof product> => Boolean(product))
  return <CustomerWishlist products={wishlist} />
}
