import { getCurrentCustomer } from '@/backend/storefront/data'
import { sql } from '@/lib/db'
import { isPhilippineCityInProvince } from '@/domain/commerce/philippines-geography'

type AddressInput = {
  label?: unknown
  recipientName?: unknown
  phone?: unknown
  province?: unknown
  city?: unknown
  barangay?: unknown
  streetAddress?: unknown
  postalCode?: unknown
  landmark?: unknown
  isDefault?: unknown
}

function required(input: AddressInput, key: keyof AddressInput, max: number) {
  const value = input[key]
  return typeof value === 'string' && value.trim() && value.trim().length <= max
    ? value.trim()
    : null
}

export async function POST(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) return Response.json({ error: 'Sign in to save an address.' }, { status: 401 })
  const input = (await request.json().catch(() => null)) as AddressInput | null
  if (!input) return Response.json({ error: 'Enter a complete delivery address.' }, { status: 400 })

  const address = {
    label:
      typeof input.label === 'string' && input.label.trim()
        ? input.label.trim().slice(0, 50)
        : 'Home',
    recipientName: required(input, 'recipientName', 120),
    phone: required(input, 'phone', 40),
    province: required(input, 'province', 100),
    city: required(input, 'city', 100),
    barangay: required(input, 'barangay', 100),
    streetAddress: required(input, 'streetAddress', 1000),
    postalCode: typeof input.postalCode === 'string' ? input.postalCode.trim().slice(0, 20) : '',
    landmark: typeof input.landmark === 'string' ? input.landmark.trim().slice(0, 160) : '',
    isDefault: input.isDefault === true,
  }
  if (
    !address.recipientName ||
    !address.phone ||
    !address.province ||
    !address.city ||
    !address.barangay ||
    !address.streetAddress
  ) {
    return Response.json({ error: 'Complete every required delivery address field.' }, { status: 400 })
  }

  // Philippine address validation
  const province = address.province?.trim() || '';
  const city = address.city?.trim() || '';
  if (!isPhilippineCityInProvince(province, city)) {
    return Response.json(
      { error: 'Choose a valid city or municipality for the selected province.' },
      { status: 400 }
    )
  }

  try {
    const saved = await sql.begin(async (tx) => {
      if (address.isDefault) {
        await tx`
          update public.customer_addresses set is_default = false
          where customer_auth_id = ${customer.authId}::uuid and is_default = true
        `
      }
      const rows = await tx<{ address_id: number }[]>`
        insert into public.customer_addresses (
          customer_auth_id, label, recipient_name, phone, province, city, barangay,
          street_address, postal_code, landmark, is_default
        ) values (
          ${customer.authId}::uuid, ${address.label}, ${address.recipientName}, ${address.phone},
          ${address.province}, ${address.city}, ${address.barangay}, ${address.streetAddress},
          ${address.postalCode || null}, ${address.landmark || null}, ${address.isDefault}
        ) returning address_id
      `
      return rows[0].address_id
    })
    return Response.json({ ok: true, result: { id: String(saved) } })
  } catch (error) {
    console.error('Saving customer address failed:', error)
    return Response.json({ error: 'Unable to save this address. Try again.' }, { status: 500 })
  }
}
