import { NextResponse, type NextRequest } from 'next/server'
import { createSupabaseAuthClient } from '@/lib/supabase'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createSupabaseAuthClient({
    getAll: () => request.cookies.getAll(),
    setAll: (cookies) => {
      cookies.forEach(({ name, value }) => request.cookies.set(name, value))
      response = NextResponse.next({ request })
      cookies.forEach(({ name, value, options }) =>
        response.cookies.set(name, value, options),
      )
    },
  })

  // getClaims() verifies the access token locally against the project's
  // asymmetric signing keys (cached JWKS) and, when the token is about to
  // expire, refreshes it first and writes the rotated cookies to the response.
  try {
    const { error } = await supabase.auth.getClaims()
    if (error) throw error
  } catch {
    // A stale or missing refresh token must not crash the request. Drop the
    // Supabase auth cookies so the user is treated as signed out and lands on
    // the login redirect instead of an "Invalid Refresh Token" error.
    for (const { name } of request.cookies.getAll()) {
      if (name.startsWith('sb-') && name.includes('auth-token')) {
        request.cookies.delete(name)
        response.cookies.delete(name)
      }
    }
  }

  return response
}

export const config = {
  matcher: [
    // Run the session refresh on app pages and app API routes only.
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
