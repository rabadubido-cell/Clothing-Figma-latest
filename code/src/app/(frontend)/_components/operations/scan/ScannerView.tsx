import { useState } from 'react'
import { QrCode } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { Empty, SectionHeading, Status, Table } from '../WorkspacePrimitives'
import { QrStockInPanel } from '../inventory/QrStockInPanel'

export function ScannerView({
  data,
  onComplete,
  role,
}: {
  data: OperationsData
  onComplete: (message: string) => void
  role: string
}) {
  const [salesLookup, setSalesLookup] = useState('')
  const matchingVariants = data.variants.filter((variant) =>
    `${variant.sku} ${variant.product} ${variant.barcode}`
      .toLowerCase()
      .includes(salesLookup.toLowerCase()),
  )
  if (role === 'sales') {
    return (
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <section className="surface p-5">
          <div className="scanner-viewfinder">
            <QrCode size={48} />
            <p>Scan a SKU for sales lookup</p>
            <small>Check sellable availability without changing stock.</small>
          </div>
          <label className="form-label mt-5" htmlFor="sales-scan-lookup">
            Barcode or SKU
          </label>
          <input
            className="field"
            id="sales-scan-lookup"
            onChange={(event) => setSalesLookup(event.target.value)}
            placeholder="Scan or enter a SKU"
            value={salesLookup}
          />
        </section>
        <section className="surface self-start">
          <SectionHeading
            subtitle="Read-only product availability for sales and customer support"
            title="Availability result"
          />
          <Table
            columns={['Variant', 'Product', 'Available', 'Reserved', 'Inbound', 'Status']}
            rows={(salesLookup ? matchingVariants : data.variants.slice(0, 6)).map((variant) => [
              <strong key="sku">{variant.sku}</strong>,
              `${variant.product} · ${variant.color} / ${variant.size}`,
              variant.available,
              variant.reserved,
              variant.inbound,
              <Status
                key="status"
                value={variant.available <= variant.reorderPoint ? 'Low stock' : 'Healthy'}
              />,
            ])}
            empty={
              <Empty
                body="Try another barcode, SKU, or product name."
                title="No matching variant"
              />
            }
          />
        </section>
      </div>
    )
  }
  return (
    <section className="surface p-5">
      <QrStockInPanel onComplete={onComplete} />
    </section>
  )
}
