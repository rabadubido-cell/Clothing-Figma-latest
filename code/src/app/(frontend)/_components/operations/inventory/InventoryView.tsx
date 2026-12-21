import { useState } from 'react'
import { ClipboardCheck, QrCode, SlidersHorizontal } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { Empty, formatDate, SectionHeading, Status, Table } from '../WorkspacePrimitives'
import { Segmented, Toolbar } from '../shared/WorkspaceLists'

export function InventoryView({
  data,
  location,
  onForm,
  onQrStockIn,
  readOnly,
  role,
}: {
  data: OperationsData
  location: string
  onForm: (form: 'cycle' | 'adjustment') => void
  onQrStockIn: () => void
  readOnly: boolean
  role: string
}) {
  const [view, setView] = useState('By variant')
  const balances =
    location === 'All locations'
      ? data.locationInventory
      : data.locationInventory.filter((item) => item.location === location)
  return (
    <div className="space-y-6">
      <section className="surface">
        <Toolbar>
          <Segmented
            options={['By variant', 'By product', 'By channel', 'By location']}
            value={view}
            onChange={setView}
          />
          {!readOnly && (
            <div className="flex gap-2">
              {['administrator', 'inventory'].includes(role) && (
                <button className="primary-button" onClick={onQrStockIn} type="button">
                  <QrCode size={15} /> Scan box QR
                </button>
              )}
              <button className="secondary-button" onClick={() => onForm('cycle')} type="button">
                <ClipboardCheck size={15} /> Cycle count
              </button>
              <button className="secondary-button" onClick={() => onForm('adjustment')}>
                <SlidersHorizontal size={15} /> Adjust stock
              </button>
            </div>
          )}
        </Toolbar>
        <Table
          columns={[
            'Variant',
            'Location',
            'On hand',
            'Reserved',
            'Available',
            'Inbound',
            'Reorder',
          ]}
          rows={balances.map((item) => [
            <div key="variant">
              <strong>{item.sku}</strong>
              <small>{view}</small>
            </div>,
            item.location,
            item.onHand,
            item.reserved,
            <strong
              className={item.available <= item.reorderPoint ? 'text-amber-700' : ''}
              key="available"
            >
              {item.available}
            </strong>,
            item.inbound,
            item.reorderPoint,
          ])}
          empty={
            <Empty
              title="No stock at this location"
              body="Choose another location or receive inventory."
            />
          }
        />
      </section>
      <section className="surface">
        <SectionHeading
          action={<button className="text-action">Export ledger</button>}
          subtitle="Sales, returns, transfers, adjustments, receipts, and production"
          title="Stock movement history"
        />
        <Table
          columns={['Date', 'Variant', 'Event', 'Location', 'Reference', 'Change', 'Balance']}
          rows={data.transactions.map((item) => [
            formatDate(item.date),
            <strong key="sku">{item.sku}</strong>,
            <Status key="type" value={item.type} />,
            item.destination ? `${item.location} → ${item.destination}` : item.location,
            item.reference,
            <strong className={item.quantity > 0 ? 'text-emerald-700' : 'text-red-700'} key="qty">
              {item.quantity > 0 ? '+' : ''}
              {item.quantity}
            </strong>,
            item.balance,
          ])}
        />
      </section>
    </div>
  )
}
