import { cookies } from 'next/headers'
import { createSupabaseAuthClient } from '@/lib/supabase'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as { password?: unknown } | null
  const password = typeof input?.password === 'string' ? input.password : ''
  if (password.length < 8) {
    return Response.json({ error: 'Use a password with at least 8 characters.' }, { status: 400 })
  }
  try {
    const cookieStore = await cookies()
    const supabase = createSupabaseAuthClient({
      getAll: () => cookieStore.getAll(),
      setAll: (values) => {
        values.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
      },
    })
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return Response.json({ error: 'Open the reset link from your email to continue.' }, { status: 401 })

    const { error } = await supabase.auth.updateUser({ password })
    if (error) return Response.json({ error: 'Unable to reset password. Request a new link and try again.' }, { status: 400 })
    return Response.json({ ok: true, redirect: '/login' })
  } catch (error) {
    console.error('Password reset failed:', error)
    return Response.json({ error: 'Unable to reset password right now.' }, { status: 500 })
  }
}
