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
  await supabase.auth.getClaims()

  return response
}

export const config = {
  matcher: [
    // Run the session refresh on app pages and app API routes only.
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
