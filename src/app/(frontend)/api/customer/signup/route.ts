import {
  createCustomerAuthClient,
  getCustomerEmailDeliverySetupError,
  getCustomerVerificationRedirectUrl,
} from '@/backend/storefront/auth'
import { ensureCustomerProfileFromAuthenticatedAuth } from '@/backend/storefront/data'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as {
    email?: unknown
    password?: unknown
    fullName?: unknown
    phone?: unknown
  } | null
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  const password = typeof input?.password === 'string' ? input.password : ''
  const fullName = typeof input?.fullName === 'string' ? input.fullName.trim() : ''
  const phone = typeof input?.phone === 'string' ? input.phone.trim() : ''

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }
  if (password.length < 8) {
    return Response.json({ error: 'Use a password with at least 8 characters.' }, { status: 400 })
  }
  if (!fullName || fullName.length > 120 || !phone || phone.length > 40) {
    return Response.json({ error: 'Enter your name and a valid phone number.' }, { status: 400 })
  }

  try {
    const supabase = await createCustomerAuthClient()
    let emailRedirectTo: string
    try {
      emailRedirectTo = getCustomerVerificationRedirectUrl()
    } catch (error) {
      console.error('Customer verification URL is not configured:', error)
      return Response.json(
        { error: 'Customer email verification is not configured for this site.' },
        { status: 503 },
      )
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        data: { full_name: fullName, phone },
      },
    })
    if (error) {
      const deliveryError = getCustomerEmailDeliverySetupError(error)
      if (deliveryError) {
        return Response.json({ error: deliveryError }, { status: 503 })
      }
      console.error('Customer signup failed:', { code: error.code, status: error.status })
      if (error.status === 429) {
        return Response.json(
          { error: 'Too many account requests. Wait a few minutes before trying again.' },
          { status: 429 },
        )
      }
      if (error.status !== undefined && error.status >= 500) {
        return Response.json(
          {
            error:
              'Supabase could not send the verification email. Check email delivery settings and try again.',
          },
          { status: 502 },
        )
      }
      return Response.json(
        { error: 'Unable to create the account. Check the details and try again.' },
        { status: 400 },
      )
    }
    if (data.session && data.user) {
      const profile = await ensureCustomerProfileFromAuthenticatedAuth(data.user)
      if (!profile) {
        return Response.json({ ok: true, authenticated: true, profileRequired: true })
      }
      return Response.json({ ok: true, authenticated: true })
    }
    return Response.json({ ok: true, verificationRequired: true })
  } catch (error) {
    console.error('Customer signup failed:', error)
    return Response.json(
      { error: 'Unable to sign up right now. Try again shortly.' },
      { status: 500 },
    )
  }
}
