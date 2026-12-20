import { sql } from '@/lib/db'
import { getThirtyDayVelocity, getReorderPoint } from '@/lib/inventory-metrics'

export async function GET() {
  const velocity = await getThirtyDayVelocity()
  const leadDays = 7 // example lead time – pull from supplier config if desired
  const rop = getReorderPoint(leadDays)

  // simplified on‑hand lookup (sum per variant)
  const variants = await sql<{ variant_id: number; on_hand: number }[]>`
    select v.variant_id, coalesce(sum(i.quantity_on_hand),0) as on_hand
    from public.product_variants v
    left join public.inventory i on i.variant_id = v.variant_id
    group by v.variant_id
  `

  const items = variants.map((v) => ({
    variant_id: v.variant_id,
    on_hand: v.on_hand,
    reorder_point: rop,
  }))

  return Response.json({ velocity, rop, items })
}