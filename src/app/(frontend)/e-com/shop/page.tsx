import { getStorefrontCatalog } from '@/backend/storefront/data'
import { Storefront } from '../../_components/operations/storefront/Storefront'

export const dynamic = 'force-dynamic'

export default async function ShopPage() {
  const products = await getStorefrontCatalog()
  return <Storefront products={products} />
}
