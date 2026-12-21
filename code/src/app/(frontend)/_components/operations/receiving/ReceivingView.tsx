import { ClipboardCheck } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { Empty, formatDate, SectionHeading, Status, Table } from '../WorkspacePrimitives'

export function ReceivingView({
  data,
  onNotice,
}: {
  data: OperationsData
  onNotice: (message: string) => void
}) {
  const incoming = data.purchaseOrders.filter((po) => !['received', 'rejected'].includes(po.status))
  return (
    <div className="space-y-6">
      <section className="surface">
        <SectionHeading
          action={
            <button
              className="secondary-button"
              onClick={() => onNotice('Receiving checklist opened for the next inbound shipment.')}
            >
              <ClipboardCheck size={15} /> Receiving checklist
            </button>
          }
          subtitle="Outstanding quantities, expected dates, and supplier status"
          title="Expected arrivals"
        />
        <Table
          columns={['Purchase order', 'Supplier', 'Expected', 'Outstanding', 'Status']}
          rows={incoming.map((po) => [
            <strong key="po">{po.number}</strong>,
            po.supplier,
            formatDate(po.expectedAt),
            po.items.reduce((sum, line) => sum + line.outstanding, 0),
            <Status key="status" value={po.status} />,
          ])}
          empty={
            <Empty body="New sent purchase orders will appear here." title="No inbound orders" />
          }
        />
      </section>
      <section className="surface">
        <SectionHeading
          subtitle="Completed receiving activity recorded against purchase orders"
          title="Receiving history"
        />
        <Table
          columns={['Receipt', 'Purchase order', 'Quantity received', 'Received']}
          rows={data.receipts.map((receipt) => [
            <strong key="receipt">{receipt.number}</strong>,
            receipt.po,
            receipt.quantity,
            formatDate(receipt.receivedAt),
          ])}
          empty={
            <Empty body="Completed receiving records will appear here." title="No receipts yet" />
          }
        />
      </section>
    </div>
  )
}
