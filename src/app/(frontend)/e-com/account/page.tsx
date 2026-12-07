import { redirect } from 'next/navigation'
import { getCurrentCustomer, getCustomerAccountData } from '@/backend/storefront/data'
import { CustomerAccount } from '../../_components/operations/storefront/CustomerAccount'

export default async function CustomerAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ placed?: string }>
}) {
  const customer = await getCurrentCustomer()
  if (!customer) redirect('/e-com/account/sign-in')
  const [data, params] = await Promise.all([getCustomerAccountData(customer.authId), searchParams])
  return <CustomerAccount customer={customer} data={data} placedOrder={params.placed ?? ''} />
}
