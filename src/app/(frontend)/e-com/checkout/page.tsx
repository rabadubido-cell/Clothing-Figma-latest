import { redirect } from 'next/navigation'
import {
  getCurrentCustomer,
  getConfiguredShippingProvinces,
  getCustomerAccountData,
  getStorefrontCatalog,
} from '@/backend/storefront/data'
import { CheckoutPanel } from '../../_components/operations/storefront/CheckoutPanel'

export default async function CheckoutPage() {
  const customer = await getCurrentCustomer()
  if (!customer) redirect('/login?next=/e-com/checkout')
  const [catalog, account, shippingOptions] = await Promise.all([
    getStorefrontCatalog(),
    getCustomerAccountData(customer.authId),
    getConfiguredShippingProvinces(),
  ])
  return (
    <CheckoutPanel
      addresses={account.addresses}
      catalog={catalog}
      customer={customer}
      shippingOptions={shippingOptions}
    />
  )
}
