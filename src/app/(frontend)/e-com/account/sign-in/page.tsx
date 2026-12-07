import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentCustomer } from '@/backend/storefront/data'
import { AccountAccessForm } from '@/app/(frontend)/account/sign-in/_components/AccountAccessForm'
import { StoreThemeToggle } from '@/app/(frontend)/_components/operations/storefront/StoreThemeToggle'

export default async function CustomerSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ verification?: string }>
}) {
  if (await getCurrentCustomer()) redirect('/e-com/account')
  const { verification } = await searchParams

  return (
    <main className="store-account-page">
      <header className="store-access-header">
        <Link className="store-wordmark" href="/e-com">
          THREADLINE
        </Link>
        <StoreThemeToggle />
      </header>
      <section className="store-access-card">
        <h1>Your Threadline account</h1>
        <p>Sign in to check out and follow your orders.</p>
        {verification === 'failed' && (
          <p className="store-form-error" role="alert">
            That verification link could not be used. Sign up again or contact the shop.
          </p>
        )}
        <AccountAccessForm />
      </section>
    </main>
  )
}
