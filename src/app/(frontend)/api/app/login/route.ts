import { cookies } from 'next/headers'
import { resolvePasswordSignIn } from '@/backend/auth/resolve-sign-in'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as {
    email?: string
    password?: string
  } | null
  try {
    const cookieStore = await cookies()
    const result = await resolvePasswordSignIn({
      email: input?.email ?? '',
      password: input?.password ?? '',
      next: '/admin/dashboard',
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (values) => {
          values.forEach(({ name, value, options }) => cookieStore.set(name, value, options as never))
        },
      },
    })
    if (!result.ok) return Response.json({ error: result.error, verificationRequired: result.verificationRequired ?? false }, { status: result.status })
    if (result.role !== 'staff') {
      // Staff-only endpoint: sign out customer sessions that hit it by mistake.
      const { createSupabaseAuthClient } = await import('@/lib/supabase')
      const supabase = createSupabaseAuthClient({ getAll: () => cookieStore.getAll(), setAll: () => {} })
      await supabase.auth.signOut()
      return Response.json({ error: 'This account does not have staff access.' }, { status: 403 })
    }
    return Response.json({ ok: true })
  } catch {
    return Response.json({ error: 'Unable to sign in right now. Try again shortly.' }, { status: 500 })
  }
}
