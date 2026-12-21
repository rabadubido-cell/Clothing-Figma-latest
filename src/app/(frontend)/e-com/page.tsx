import { getStorefrontCatalog } from '@/backend/storefront/data'
import { Storefront } from '../_components/operations/storefront/Storefront'

export const dynamic = 'force-dynamic'

export default async function EcommerceHomePage() {
  const products = await getStorefrontCatalog()
  return <Storefront isHome products={products} />
}
