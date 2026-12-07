import { sql } from '@/lib/db'
import { createCustomerAuthClient } from '@/backend/storefront/auth'
import { ensureCustomerProfileFromAuthenticatedAuth } from '@/backend/storefront/data'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as {
    email?: unknown
    password?: unknown
  } | null
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  const password = typeof input?.password === 'string' ? input.password : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    return Response.json({ error: 'Enter your email and password.' }, { status: 400 })
  }

  try {
    const supabase = await createCustomerAuthClient()
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error?.code === 'email_not_confirmed') {
      return Response.json(
        {
          error:
            'Verify your email address before signing in. You can resend the confirmation email.',
          verificationRequired: true,
        },
        { status: 403 },
      )
    }
    if (error || !data.user || !data.session) {
      return Response.json(
        { error: 'Email or password is incorrect, or the email has not been verified yet.' },
        { status: 401 },
      )
    }

    const staff =
      await sql`select 1 from public.users where auth_id = ${data.user.id}::uuid limit 1`
    const profiles = staff.length
      ? []
      : await sql`select 1 from public.customer_profiles where auth_id = ${data.user.id}::uuid limit 1`
    const profile = profiles.length
      ? true
      : await ensureCustomerProfileFromAuthenticatedAuth(data.user)
    if (staff.length) {
      await supabase.auth.signOut()
      return Response.json(
        { error: 'Staff accounts must sign in through the operations portal.' },
        { status: 403 },
      )
    }
    if (!profile) return Response.json({ ok: true, profileRequired: true })
    return Response.json({ ok: true })
  } catch (error) {
    console.error('Customer sign in failed:', error)
    return Response.json(
      { error: 'Unable to sign in right now. Try again shortly.' },
      { status: 500 },
    )
  }
}
