import { createSupabaseAuthStatelessClient } from '@/lib/supabase'

function siteUrl(request: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL
  // In dev the build-time fallback is localhost:3000 while the server may run
  // on another port, so derive the link from the actual request origin.
  if (process.env.NODE_ENV !== 'production' && (!configured || configured.includes('localhost'))) {
    return new URL(request.url).origin
  }
  return configured || process.env.FIGMA_PUBLIC_URL || ''
}

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }
  const base = siteUrl(request)
  if (!base) return Response.json({ error: 'Password reset is not configured for this site.' }, { status: 503 })

  try {
    const supabase = createSupabaseAuthStatelessClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: new URL('/api/auth/callback?next=/reset-password', base).toString(),
    })
    if (error) {
      console.error('Password reset request failed:', { code: error.code, status: error.status })
    }
    // Don't reveal account existence.
    return Response.json({ ok: true, message: 'If an account exists for this email, a password reset link will be sent.' })
  } catch (error) {
    console.error('Password reset request failed:', error)
    return Response.json({ error: 'Unable to request a password reset right now.' }, { status: 500 })
  }
}
