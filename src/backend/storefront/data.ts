import 'server-only'
import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { createSupabaseAuthClient, createSupabaseAuthStatelessClient } from '@/lib/supabase'

type StoreImage = { url: string; altText: string; optimized: boolean }
type StoreImageRow = { storagePath: string; altText: string }

export type StoreVariant = {
  id: string
  productSizeId: string
  sku: string
  size: string
  sizeSystem: string
  equivalents: Record<string, string>
  color: string
  price: number
  available: number
  images: StoreImage[]
}

export type StoreProduct = {
  id: string
  name: string
  category: string
  audience: string | null
  description: string
  variants: StoreVariant[]
}

type CustomerProfileRow = {
  auth_id: string
  email: string
  full_name: string
  phone: string
}

type VerifiedAuthUser = {
  id: string
  email?: string
  email_confirmed_at?: string | null
  user_metadata?: Record<string, unknown> | null
}

function customerProfile(profile: CustomerProfileRow) {
  return {
    authId: String(profile.auth_id),
    email: profile.email,
    fullName: profile.full_name,
    phone: profile.phone,
  }
}

export async function ensureCustomerProfileFromVerifiedAuth(user: VerifiedAuthUser) {
  if (!user.email_confirmed_at) return null
  return ensureCustomerProfileFromAuthenticatedAuth(user)
}

export async function ensureCustomerProfileFromAuthenticatedAuth(user: VerifiedAuthUser) {
  if (!user.email) return null
  const fullName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim().slice(0, 120)
      : ''
  const phone =
    typeof user.user_metadata?.phone === 'string'
      ? user.user_metadata.phone.trim().slice(0, 40)
      : ''
  if (!fullName || !phone) return null

  const staff = await sql`select 1 from public.users where auth_id = ${user.id}::uuid limit 1`
  if (staff.length) return null

  await sql`
    insert into public.customer_profiles (auth_id, email, full_name, phone)
    values (${user.id}::uuid, ${user.email.toLowerCase()}, ${fullName}, ${phone})
    on conflict (auth_id) do nothing
  `
  const profiles = await sql<CustomerProfileRow[]>`
    select auth_id, email, full_name, phone
    from public.customer_profiles
    where auth_id = ${user.id}::uuid
    limit 1
  `
  return profiles[0] ? customerProfile(profiles[0]) : null
}

export async function getStorefrontCatalog(): Promise<StoreProduct[]> {
  const imageStorage = createSupabaseAuthStatelessClient().storage.from('product-images')
  const rows = await sql<
    {
      id: string | number
      name: string
      category: string
      audience: string | null
      description: string | null
      variants: Array<Omit<StoreVariant, 'images'> & { images: StoreImageRow[] }>
    }[]
  >`
    select
      p.product_id as id,
      p.product_name as name,
      coalesce(c.category_name, 'Uncategorized') as category,
      to_jsonb(p)->>'audience' as audience,
      p.description,
      coalesce((
        select json_agg(json_build_object(
          'id', v.variant_id,
          'productSizeId', ps.product_size_id,
          'sku', v.sku,
          'size', size.size_name,
          'sizeSystem', size.size_system,
          'equivalents', coalesce((
            select json_object_agg(eq.size_system, equivalent.size_name)
            from public.product_size_equivalents eq
            join public.sizes equivalent on equivalent.size_id = eq.size_id
            where eq.product_size_id = ps.product_size_id
          ), '{}'::json),
          'color', color.color_name,
          'price', v.price,
          'images', coalesce((
            select json_agg(json_build_object(
              'storagePath', img.storage_path,
              'altText', img.alt_text
            ) order by img.sort_order, img.product_image_id)
            from public.product_images img
            where img.variant_id = v.variant_id
          ), '[]'::json),
          'available', greatest(
            coalesce(i.quantity_on_hand, 0) - coalesce((
              select sum(oi.quantity)
              from public.customer_order_items oi
              join public.customer_orders o on o.order_id = oi.order_id
              where oi.variant_id = v.variant_id
                and o.status in ('pending_review', 'accepted', 'preparing')
            ), 0),
            0
          )
        ) order by size.sort_order, size.size_name, color.color_name, v.variant_id)
        from public.product_variants v
        join public.product_sizes ps on ps.product_size_id = v.product_size_id
        join public.sizes size on size.size_id = ps.size_id
        join public.colors color on color.color_id = v.color_id
        left join public.inventory i on i.variant_id = v.variant_id
        where v.product_id = p.product_id and v.active = true
      ), '[]'::json) as variants
    from public.products p
    left join public.categories c on c.category_id = p.category_id
    where exists (
      select 1 from public.product_variants v
      where v.product_id = p.product_id and v.active = true
    )
    order by p.created_at desc, p.product_id desc
  `

  return rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    category: row.category,
    audience: row.audience ?? null,
    description: row.description ?? '',
    variants: (row.variants ?? []).map((variant) => ({
      ...variant,
      id: String(variant.id),
      productSizeId: String(variant.productSizeId),
      price: Number(variant.price),
      available: Number(variant.available),
      images: (variant.images ?? []).map((image) => ({
        url: imageStorage.getPublicUrl(image.storagePath).data.publicUrl,
        altText: image.altText,
        optimized: false,
      })),
    })),
  }))
}

export async function getCurrentCustomer() {
  const cookieStore = await cookies()
  const supabase = createSupabaseAuthClient({
    getAll: () => cookieStore.getAll(),
    setAll: () => {},
  })
  let user: VerifiedAuthUser | null = null
  try {
    // getClaims() verifies the JWT locally (asymmetric keys, cached JWKS),
    // avoiding the extra Auth-server round trip getUser() always makes.
    const { data } = await supabase.auth.getClaims()
    const claims = data?.claims
    if (claims?.sub) {
      user = {
        id: claims.sub,
        email: typeof claims.email === 'string' ? claims.email : undefined,
        user_metadata: claims.user_metadata,
      }
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthSessionMissingError') return null
    throw error
  }
  if (!user || !user.email) return null

  const [staff, profiles] = await Promise.all([
    sql`select 1 from public.users where auth_id = ${user.id}::uuid limit 1`,
    sql<CustomerProfileRow[]>`
    select auth_id, email, full_name, phone
    from public.customer_profiles
    where auth_id = ${user.id}::uuid
    limit 1
    `,
  ])
  if (staff.length) return null
  const profile = profiles[0]
  return profile ? customerProfile(profile) : ensureCustomerProfileFromAuthenticatedAuth(user)
}

export async function getCustomerWishlistProductIds(authId: string) {
  const rows = await sql<{ product_id: string | number }[]>`
    select product_id
    from public.customer_wishlists
    where customer_auth_id = ${authId}::uuid
    order by created_at desc, product_id desc
  `
  return rows.map((row) => String(row.product_id))
}

export async function getCustomerAccountData(authId: string) {
  const [addressRows, orderRows] = await Promise.all([
    sql<
      {
        id: string | number
        label: string
        recipient_name: string
        phone: string
        province: string
        city: string
        barangay: string
        street_address: string
        postal_code: string | null
        landmark: string | null
        is_default: boolean
      }[]
    >`
      select
        address_id as id, label, recipient_name, phone, province, city, barangay,
        street_address, postal_code, landmark, is_default
      from public.customer_addresses
      where customer_auth_id = ${authId}::uuid
      order by is_default desc, created_at desc
    `,
    sql<
      {
        id: string | number
        number: string
        status: string
        total: number
        created_at: Date | string
        courier_name: string | null
        tracking_number: string | null
        items: Array<{
          productName: string
          sku: string
          size: string
          sizeSystem: string | null
          color: string
          quantity: number
          unitPrice: number
        }>
      }[]
    >`
      select
        o.order_id as id,
        o.order_number as number,
        o.status,
        o.total_amount as total,
        o.created_at,
        o.courier_name,
        o.tracking_number,
        coalesce((
          select json_agg(json_build_object(
            'productName', i.product_name,
            'sku', i.sku,
            'size', i.size,
            'sizeSystem', i.size_system,
            'color', i.color,
            'quantity', i.quantity,
            'unitPrice', i.unit_price
          ) order by i.order_item_id)
          from public.customer_order_items i
          where i.order_id = o.order_id
        ), '[]'::json) as items
      from public.customer_orders o
      where o.customer_auth_id = ${authId}::uuid
      order by o.created_at desc
      limit 100
    `,
  ])

  return {
    addresses: addressRows.map((address) => ({
      id: String(address.id),
      label: address.label,
      recipientName: address.recipient_name,
      phone: address.phone,
      province: address.province,
      city: address.city,
      barangay: address.barangay,
      streetAddress: address.street_address,
      postalCode: address.postal_code,
      landmark: address.landmark,
      isDefault: address.is_default,
    })),
    orders: orderRows.map((order) => ({
      id: String(order.id),
      number: order.number,
      status: order.status,
      total: Number(order.total),
      createdAt: new Date(order.created_at).toISOString(),
      courierName: order.courier_name,
      trackingNumber: order.tracking_number,
      items: order.items.map((item) => ({
        ...item,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      })),
    })),
  }
}

export async function getConfiguredShippingProvinces() {
  const rows = await sql<
    { province: string; provinceKey: string; zone: string; fee: string | number }[]
  >`
    select p.province_name as province, p.province_key as "provinceKey",
      z.zone_name as zone, z.shipping_fee as fee
    from public.shipping_zone_provinces p
    join public.shipping_zones z on z.zone_id = p.zone_id
    where z.active = true and z.shipping_fee is not null
    order by p.province_name
  `
  return rows.map((row) => ({
    province: row.province,
    provinceKey: row.provinceKey,
    zone: row.zone,
    fee: Number(row.fee),
  }))
}
