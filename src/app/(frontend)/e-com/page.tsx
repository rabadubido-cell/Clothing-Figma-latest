import { getStorefrontCatalog } from '@/backend/storefront/data'
import { Storefront } from '../_components/operations/storefront/Storefront'

export default async function EcommerceHomePage() {
  const products = await getStorefrontCatalog()
  return <Storefront isHome products={products} />
}
