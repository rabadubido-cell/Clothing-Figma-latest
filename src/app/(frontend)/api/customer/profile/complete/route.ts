import { createCustomerAuthClient } from '@/backend/storefront/auth'
import { sql } from '@/lib/db'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as {
    fullName?: unknown
    phone?: unknown
  } | null
  const fullName = typeof input?.fullName === 'string' ? input.fullName.trim() : ''
  const phone = typeof input?.phone === 'string' ? input.phone.trim() : ''
  if (!fullName || fullName.length > 120 || !phone || phone.length > 40) {
    return Response.json({ error: 'Enter your name and a valid phone number.' }, { status: 400 })
  }

  try {
    const supabase = await createCustomerAuthClient()
    const { data, error } = await supabase.auth.getUser()
    const user = data.user
    if (error || !user?.email) {
      return Response.json(
        { error: 'Sign in before completing your customer profile.' },
        { status: 401 },
      )
    }

    const staff = await sql`select 1 from public.users where auth_id = ${user.id}::uuid limit 1`
    if (staff.length) {
      await supabase.auth.signOut()
      return Response.json(
        { error: 'Staff accounts must sign in through the operations portal.' },
        { status: 403 },
      )
    }

    await sql`
      insert into public.customer_profiles (auth_id, email, full_name, phone)
      values (${user.id}::uuid, ${user.email.toLowerCase()}, ${fullName}, ${phone})
      on conflict (auth_id) do update
      set email = excluded.email,
          full_name = excluded.full_name,
          phone = excluded.phone,
          updated_at = now()
    `
    return Response.json({ ok: true })
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code)
        : undefined
    if (code === '23505') {
      return Response.json(
        { error: 'This email is already linked to another customer profile.' },
        { status: 409 },
      )
    }
    console.error('Customer profile completion failed:', { code })
    return Response.json(
      { error: 'Unable to save your customer profile right now. Try again shortly.' },
      { status: 500 },
    )
  }
}
