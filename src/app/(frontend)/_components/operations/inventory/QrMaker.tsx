'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { OperationsData } from '@/backend/operations/data'

export function QrMaker({ data }: { data: OperationsData }) {
  const [variantId, setVariantId] = useState(data.variants[0]?.id ?? '')
  const [quantity, setQuantity] = useState(1)
  const [direction, setDirection] = useState<'in' | 'out'>('in')
  const [svg, setSvg] = useState('')

  const variant = data.variants.find((item) => item.id === variantId)
  const payload = JSON.stringify({
    product: variant?.product ?? '',
    variant: variant?.sku ?? '',
    quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : 1,
    size: variant?.size ?? '',
  })

  useEffect(() => {
    let cancelled = false
    QRCode.toString(payload, { type: 'svg', margin: 1, width: 240 })
      .then((markup) => {
        if (!cancelled) setSvg(markup)
      })
      .catch(() => {
        if (!cancelled) setSvg('')
      })
    return () => {
      cancelled = true
    }
  }, [payload])

  return (
    <div className="space-y-4">
      <label>
        <span className="form-label">Variant</span>
        <select className="field" onChange={(event) => setVariantId(event.target.value)} value={variantId}>
          {data.variants.map((item) => (
            <option key={item.id} value={item.id}>
              {item.sku} — {item.product} · {item.color}/{item.size}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="form-label">Quantity</span>
          <input
            className="field"
            min={1}
            onChange={(event) => setQuantity(Number(event.target.value))}
            type="number"
            value={quantity}
          />
        </label>
        <label>
          <span className="form-label">Direction</span>
          <select
            className="field"
            onChange={(event) => setDirection(event.target.value as 'in' | 'out')}
            value={direction}
          >
            <option value="in">Stock in</option>
            <option value="out">Stock out</option>
          </select>
        </label>
      </div>
      <div className="grid place-items-center gap-2 rounded-xl border border-slate-200 p-4">
        {svg ? (
          <div aria-label="Generated QR code" dangerouslySetInnerHTML={{ __html: svg }} role="img" />
        ) : (
          <p className="text-sm text-slate-500">Generating…</p>
        )}
        <p className="text-xs text-slate-500">
          Scan this in {direction === 'in' ? 'QR stock in' : 'QR stock out'}.
        </p>
      </div>
      <pre className="overflow-auto rounded-lg bg-slate-50 p-3 text-xs">{payload}</pre>
    </div>
  )
}
