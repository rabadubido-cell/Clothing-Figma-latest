import {
  createCustomerAuthClient,
  getCustomerEmailDeliverySetupError,
  getCustomerVerificationRedirectUrl,
} from '@/backend/storefront/auth'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }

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

  try {
    const supabase = await createCustomerAuthClient()
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo },
    })
    if (error) {
      const deliveryError = getCustomerEmailDeliverySetupError(error)
      if (deliveryError) {
        return Response.json({ error: deliveryError }, { status: 503 })
      }
      console.error('Customer verification resend failed:', {
        code: error.code,
        status: error.status,
      })
      if (error.status === 429) {
        return Response.json(
          { error: 'Too many verification requests. Wait a few minutes before trying again.' },
          { status: 429 },
        )
      }
      return Response.json(
        {
          error:
            'Unable to send the verification email. Check email delivery settings and try again.',
        },
        { status: 502 },
      )
    }

    return Response.json({
      ok: true,
      message:
        'If this address has an account awaiting verification, a confirmation email will be sent.',
    })
  } catch (error) {
    console.error('Customer verification resend failed:', error)
    return Response.json(
      { error: 'Unable to resend the verification email. Try again shortly.' },
      { status: 500 },
    )
  }
}
