import { ArrowRight, Truck, Warehouse } from 'lucide-react'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { Empty, formatDate, human, SectionHeading, Status, Table } from '../WorkspacePrimitives'

export function WarehousesView({
  data,
  onTransfer,
  readOnly,
}: {
  data: Pick<OperationsData, 'locations' | 'locationInventory' | 'transfers'>
  onTransfer: () => void
  readOnly: boolean
}) {
  const [selectedID, setSelectedID] = useState(data.locations[0]?.id ?? '')
  const selected = data.locations.find((item) => item.id === selectedID) ?? data.locations[0]
  const balances = data.locationInventory.filter((item) => item.locationId === selected?.id)
  return (
    <div className="space-y-6">
      <div className="location-grid">
        {data.locations.map((item) => {
          const units = data.locationInventory
            .filter((balance) => balance.locationId === item.id)
            .reduce((sum, balance) => sum + balance.onHand, 0)
          return (
            <button
              aria-pressed={selected?.id === item.id}
              className={`location-card min-h-11 ${selected?.id === item.id ? 'location-card-active' : ''}`}
              key={item.id}
              onClick={() => setSelectedID(item.id)}
              type="button"
            >
              <span className="location-icon">
                {item.type === '3pl' ? <Truck size={18} /> : <Warehouse size={18} />}
              </span>
              <span className="min-w-0 flex-1 text-left">
                <strong>{item.name}</strong>
                <small>{item.code} · {human(item.type)}</small>
              </span>
              <span className="text-right">
                <strong className="tabular">{units}</strong>
                <small>units</small>
              </span>
            </button>
          )
        })}
      </div>
      {selected && (
        <section className="surface">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-slate-950">{selected.name}</h2>
                <Status value={selected.status} />
              </div>
              <p className="mt-1 text-sm text-slate-600">{selected.address} · {selected.contact}</p>
            </div>
            {!readOnly && (
              <button className="secondary-button min-h-11" onClick={onTransfer} type="button">
                <ArrowRight size={15} /> Transfer stock
              </button>
            )}
          </div>
          <Table
            columns={['Variant', 'On hand', 'Reserved', 'Available', 'Inbound', 'Status']}
            rows={balances.map((item) => [
              <strong key="sku">{item.sku}</strong>,
              item.onHand,
              item.reserved,
              item.available,
              item.inbound,
              <Status key="status" value={item.available <= item.reorderPoint ? 'Low stock' : 'Healthy'} />,
            ])}
            empty={<Empty title="No stock at this location" body="Transfer or receive inventory to populate this location." />}
          />
        </section>
      )}
      <section className="surface">
        <SectionHeading subtitle="Source, destination, items, and handoff status" title="Stock transfers" />
        <Table
          columns={['Transfer', 'Route', 'Units', 'Shipped', 'Status', 'Next step']}
          rows={data.transfers.map((transfer) => [
            <strong key="number">{transfer.number}</strong>,
            `${transfer.source} → ${transfer.destination}`,
            transfer.itemCount,
            formatDate(transfer.shippedAt),
            <Status key="status" value={transfer.status} />,
            transfer.status === 'in-transit' ? 'Confirm receipt' : 'Prepare shipment',
          ])}
          empty={<Empty title="No stock transfers" body="Existing transfers will appear here." />}
        />
      </section>
    </div>
  )
}
