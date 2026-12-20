import { useEffect, useState } from 'react'

type Discrepancy = {
  discrepancy_log_id: number
  expected_qty: number
  received_qty: number | null
  noted_by: string | null
  created_at: string
}

export function DiscrepancyLog({ poId }: { poId: string }) {
  const [discrepancies, setDiscrepancies] = useState<Discrepancy[]>([])
  useEffect(() => {
    fetch(`/api/purchase-orders/${poId}/discrepancies?poId=${poId}`, {
      credentials: 'include',
    })
      .then((r) => r.json())
      .then((data) => setDiscrepancies(data.discriminants ?? data.discrepancies ?? []))
      .catch(() => setDiscrepancies([]))
  }, [poId])

  return (
    <section>
      <h4>Discrepancy log for PO {poId}</h4>
      {discrepancies.length === 0 ? (
        <p>No discrepancies recorded.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Expected</th>
              <th>Received</th>
              <th>Difference</th>
              <th>Noted by</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {discrepancies.map((d) => (
              <tr key={d.discrepancy_log_id}>
                <td>{d.expected_qty}</td>
                <td>{d.received_qty ?? ''}</td>
                <td>{d.expected_qty - (d.received_qty ?? 0)}</td>
                <td>{d.noted_by}</td>
                <td>{new Date(d.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}