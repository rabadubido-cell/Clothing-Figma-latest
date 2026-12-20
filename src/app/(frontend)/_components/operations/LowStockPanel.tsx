import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

type VariantOnHand = {
  variant_id: number
  on_hand: number
  reorder_point: number
}

export function LowStockPanel() {
  const router = useRouter()
  const [items, setItems] = useState<VariantOnHand[]>([])
  const [velocity, setVelocity] = useState<number | null>(null)
  const [rop, setRop] = useState<number | null>(null)

  useEffect(() => {
    fetch('/api/dashboard/low-stock', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        setVelocity(data.velocity)
        setRop(data.rop)
        setItems(data.items)
      })
      .catch(() => {
        setVelocity(null)
        setRop(null)
        setItems([])
      })
  }, [])

  return (
    <section className="surface p-5">
      <div className="section-heading">
        <div>
          <h3>Low‑stock panel</h3>
          <p>30‑day sales velocity: {velocity ?? '–'} units/day</p>
          <p>Reorder point (lead 7 days + safety 20): {rop ?? '–'}</p>
        </div>
        <Link className="text-action" href="/admin/inventory">
          View inventory
        </Link>
      </div>

      <div className="table-wrap max-h-80 overflow-y-auto">
        <table>
          <thead>
            <tr>
              <th>Variant</th>
              <th>On‑hand</th>
              <th>Reorder point</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <tr key={v.variant_id}>
                <td>
                  <a
                    href={`/product/${v.variant_id}`}
                    className="underline text-primary hover:underline-opacity-100"
                    target="_blank"
                    rel="noopener"
                  >
                    {v.variant_id}
                  </a>
                </td>
                <td>{v.on_hand}</td>
                <td>{v.reorder_point}</td>
                <td>{v.on_hand <= v.reorder_point ? 'Low stock' : 'OK'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-slate-500">
        {items.filter((v) => v.on_hand <= v.reorder_point).length === 1
          ? '1 low‑stock detected.'
          : `${items.filter((v) => v.on_hand <= v.reorder_point).length} low‑stocks detected.`}
      </p>
    </section>
  )
}