import { createSupabaseAuthStatelessClient } from '@/lib/supabase'

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || process.env.FIGMA_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000')
}

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }
  const base = siteUrl()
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
