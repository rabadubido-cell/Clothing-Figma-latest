import { getCurrentCustomer } from '@/backend/storefront/data'
import { sql } from '@/lib/db'

type ProfileInput = { fullName?: unknown; phone?: unknown }

function validationError(fields: Record<string, string>) {
  return Response.json(
    {
      error: {
        code: 'validation_error',
        message: 'Check the highlighted profile details.',
        fields,
      },
    },
    { status: 400 },
  )
}

export async function PATCH(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) {
    return Response.json(
      {
        error: {
          code: 'authentication_required',
          message: 'Verify your email and sign in to update your profile.',
        },
      },
      { status: 401 },
    )
  }

  const input = (await request.json().catch(() => null)) as ProfileInput | null
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return validationError({ form: 'Submit a valid profile form.' })
  }
  const unknownFields = Object.keys(input).filter((key) => key !== 'fullName' && key !== 'phone')
  if (unknownFields.length) {
    return validationError({ form: 'Only your display name and phone number can be changed here.' })
  }

  const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim() : ''
  const fields: Record<string, string> = {}
  if (!fullName || fullName.length > 120 || /[\u0000-\u001f\u007f]/.test(fullName)) {
    fields.fullName = 'Enter a name between 1 and 120 characters.'
  }
  if (
    phone.length > 40 ||
    !/^[+0-9().\-\s]+$/.test(phone) ||
    phone.replace(/\D/g, '').length < 7
  ) {
    fields.phone = 'Enter a phone number with at least 7 digits.'
  }
  if (Object.keys(fields).length) return validationError(fields)

  try {
    const updated = await sql<{ full_name: string; phone: string }[]>`
      update public.customer_profiles
      set full_name = ${fullName}, phone = ${phone}, updated_at = now()
      where auth_id = ${customer.authId}::uuid
      returning full_name, phone
    `
    const profile = updated[0]
    if (!profile) {
      return Response.json(
        {
          error: {
            code: 'profile_not_found',
            message: 'Your customer profile is unavailable. Sign in again and retry.',
          },
        },
        { status: 409 },
      )
    }
    return Response.json({ ok: true, result: { fullName: profile.full_name, phone: profile.phone } })
  } catch (error) {
    console.error('Updating customer profile failed:', error)
    return Response.json(
      {
        error: {
          code: 'profile_update_failed',
          message: 'Unable to save your profile right now. Try again shortly.',
        },
      },
      { status: 500 },
    )
  }
}
