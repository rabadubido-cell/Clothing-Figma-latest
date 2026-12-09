import 'server-only'
import { sql } from '@/lib/db'
import { createSupabaseAuthClient } from '@/lib/supabase'
import { roleToStaffRole, type StaffRole } from '@/backend/access/staff'
import { ensureCustomerProfileFromAuthenticatedAuth } from '@/backend/storefront/data'

type CookieAdapter = {
  getAll: () => { name: string; value: string }[]
  setAll: (cookies: { name: string; value: string; options?: Record<string, unknown> }[]) => void
}

export type SignInResult =
  | { ok: true; role: 'staff'; redirect: string }
  | { ok: true; role: 'customer'; redirect: string; profileRequired?: boolean }
  | { ok: false; status: number; error: string; verificationRequired?: boolean }

function safeNext(next: unknown, fallback: string) {
  if (typeof next !== 'string') return fallback
  if (!next.startsWith('/') || next.startsWith('//')) return fallback
  return next
}

export async function resolvePasswordSignIn(input: {
  email: string
  password: string
  next?: unknown
  cookies: CookieAdapter
}): Promise<SignInResult> {
  const email = input.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !input.password) {
    return { ok: false, status: 400, error: 'Enter your email and password.' }
  }

  const supabase = createSupabaseAuthClient(input.cookies)
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: input.password,
  })

  if (error?.code === 'email_not_confirmed') {
    return {
      ok: false,
      status: 403,
      error: 'Verify your email before signing in. You can resend the confirmation email.',
      verificationRequired: true,
    }
  }
  if (error || !data.user) {
    return { ok: false, status: 401, error: 'Email or password is incorrect.' }
  }

  const staffRows = await sql<{ user_id: string; role: string; status: string }[]>`
    select user_id, role, status
    from public.users
    where auth_id = ${data.user.id}::uuid
    limit 1
  `
  const staff = staffRows[0]
  const staffRole: StaffRole | undefined = staff ? roleToStaffRole[staff.role] : undefined
  if (staff) {
    if (staff.status !== 'Active' || !staffRole) {
      await supabase.auth.signOut()
      return { ok: false, status: 403, error: 'This account is not active.' }
    }
    return { ok: true, role: 'staff', redirect: safeNext(input.next, '/admin/dashboard') }
  }

  const profiles = await sql`
    select 1 from public.customer_profiles where auth_id = ${data.user.id}::uuid limit 1
  `
  if (profiles.length) {
    return { ok: true, role: 'customer', redirect: safeNext(input.next, '/e-com/account') }
  }

  const profile = await ensureCustomerProfileFromAuthenticatedAuth(data.user)
  if (profile) {
    return { ok: true, role: 'customer', redirect: safeNext(input.next, '/e-com/account') }
  }

  // Authenticated but no known app profile (e.g. unconfirmed/partial account). Keep session out.
  await supabase.auth.signOut()
  return {
    ok: false,
    status: 403,
    error: 'No account profile was found for this sign-in. Create an account to continue.',
  }
}
