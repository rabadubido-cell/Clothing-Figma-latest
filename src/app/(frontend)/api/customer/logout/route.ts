import { createCustomerAuthClient } from '@/backend/storefront/auth'

export async function POST() {
  const supabase = await createCustomerAuthClient()
  const { error } = await supabase.auth.signOut()
  if (error) {
    console.error('Customer sign out failed:', error)
    return Response.json({ error: 'Unable to sign out. Try again.' }, { status: 500 })
  }
  return Response.json({ ok: true })
}
