import { NextResponse } from 'next/server'
import { createCustomerAuthClient } from '@/backend/storefront/auth'
import { ensureCustomerProfileFromVerifiedAuth } from '@/backend/storefront/data'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const destination = new URL('/e-com/account', url.origin)
  if (!code) {
    return NextResponse.redirect(new URL('/login?verification=failed&next=/e-com/account', url.origin))
  }

  const supabase = await createCustomerAuthClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  const authUser = data.user
  if (error || !authUser?.email_confirmed_at || !authUser.email) {
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/login?verification=failed&next=/e-com/account', url.origin))
  }

  const profile = await ensureCustomerProfileFromVerifiedAuth(authUser)
  if (!profile) {
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/login?verification=failed&next=/e-com/account', url.origin))
  }

  return NextResponse.redirect(destination)
}
