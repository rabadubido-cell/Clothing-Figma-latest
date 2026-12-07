import { getCurrentCustomer } from '@/backend/storefront/data'
import { sql } from '@/lib/db'

function parseProductId(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const productId = Number(value)
  return Number.isSafeInteger(productId) && productId > 0 ? productId : null
}

export async function GET() {
  const customer = await getCurrentCustomer()
  if (!customer) {
    return Response.json({ ok: true, result: { verified: false, productIds: [] } })
  }

  const rows = await sql<{ product_id: string | number }[]>`
    select product_id
    from public.customer_wishlists
    where customer_auth_id = ${customer.authId}::uuid
    order by created_at desc, product_id desc
  `
  return Response.json({
    ok: true,
    result: { verified: true, productIds: rows.map((row) => String(row.product_id)) },
  })
}

export async function POST(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) return Response.json({ error: 'Verify your email and sign in to save styles.' }, { status: 401 })

  const input = (await request.json().catch(() => null)) as { productId?: unknown } | null
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => key !== 'productId')
  ) {
    return Response.json({ error: 'Choose a valid style to save.' }, { status: 400 })
  }
  const productId = parseProductId(input.productId)
  if (!productId) return Response.json({ error: 'Choose a valid style to save.' }, { status: 400 })

  const products = await sql<{ product_id: number }[]>`
    select p.product_id
    from public.products p
    where p.product_id = ${productId}
      and exists (
        select 1
        from public.product_variants v
        where v.product_id = p.product_id and v.active = true
      )
    limit 1
  `
  if (!products.length) return Response.json({ error: 'That style is no longer available.' }, { status: 404 })

  await sql`
    insert into public.customer_wishlists (customer_auth_id, product_id)
    values (${customer.authId}::uuid, ${productId})
    on conflict (customer_auth_id, product_id) do nothing
  `
  return Response.json({ ok: true, result: { productId: String(productId), saved: true } })
}

export async function DELETE(request: Request) {
  const customer = await getCurrentCustomer()
  if (!customer) return Response.json({ error: 'Verify your email and sign in to update your wishlist.' }, { status: 401 })

  const input = (await request.json().catch(() => null)) as { productId?: unknown } | null
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => key !== 'productId')
  ) {
    return Response.json({ error: 'Choose a valid style to remove.' }, { status: 400 })
  }
  const productId = parseProductId(input.productId)
  if (!productId) return Response.json({ error: 'Choose a valid style to remove.' }, { status: 400 })

  await sql`
    delete from public.customer_wishlists
    where customer_auth_id = ${customer.authId}::uuid and product_id = ${productId}
  `
  return Response.json({ ok: true, result: { productId: String(productId), saved: false } })
}
