import { NextResponse } from 'next/server'
import { createCustomerAuthClient } from '@/backend/storefront/auth'

function safeNext(value: string | null, fallback: string) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback
  return value
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const next = safeNext(url.searchParams.get('next'), '/e-com/account')
  if (!code) return NextResponse.redirect(new URL('/login?verification=failed', url.origin))

  const supabase = await createCustomerAuthClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/login?verification=failed', url.origin))
  }
  return NextResponse.redirect(new URL(next, url.origin))
}
