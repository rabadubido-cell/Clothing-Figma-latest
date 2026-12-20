import { getCurrentCustomer } from '@/backend/storefront/data'
import { sql } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ poId: string }> }) {
  const customer = await getCurrentCustomer()
  if (!customer) return Response.json({ error: 'Sign in' }, { status: 401 })

  const poIdNum = Number((await params).poId)
  if (!poIdNum) return Response.json({ error: 'Invalid poId' }, { status: 400 })

  const rows = await sql`
    select discrepancy_log_id, expected_qty, received_qty, noted_by, created_at
    from public.discrepancy_log
    where po_id = ${poIdNum}
    order by created_at desc
  `

  return Response.json({ ok: true, discrepancies: rows })
}