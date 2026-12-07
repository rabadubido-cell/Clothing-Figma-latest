import 'server-only'
import { cookies } from 'next/headers'
import { createSupabaseAuthClient } from '@/lib/supabase'

export function getCustomerVerificationRedirectUrl() {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.FIGMA_PUBLIC_URL ||
    (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000')

  if (!siteUrl) {
    throw new Error('Set NEXT_PUBLIC_SITE_URL to the published customer site URL.')
  }

  return new URL('/api/customer/auth/callback', siteUrl).toString()
}

export function getCustomerEmailDeliverySetupError(error: {
  code?: string | null
  message?: string
}) {
  const details = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase()
  if (
    details.includes('email_provider_disabled') ||
    details.includes('email provider is disabled')
  ) {
    return 'Customer sign-up requires Supabase Auth’s Email provider. Re-enable Email; to skip verification emails, disable Confirm Email instead.'
  }
  if (
    details.includes('email_address_not_authorized') ||
    details.includes('email address not authorized')
  ) {
    return 'Supabase’s default email service only sends to project team members. Configure custom SMTP in Supabase Auth to send verification emails to customer Gmail addresses.'
  }

  return null
}

export async function createCustomerAuthClient() {
  const cookieStore = await cookies()
  return createSupabaseAuthClient({
    getAll: () => cookieStore.getAll(),
    setAll: (values) => {
      values.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
    },
  })
}
