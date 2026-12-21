import { useState } from 'react'
import { type OperationsData } from '@/backend/operations/data'
import { SectionHeading, Status, Table } from '../WorkspacePrimitives'
import { Detail } from '../shared/FormFields'

export function SuppliersView({ data }: { data: OperationsData }) {
  const [selectedID, setSelectedID] = useState(data.suppliers[0]?.id ?? '')
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <section className="surface">
        <SectionHeading
          subtitle="Contacts, lead times, MOQs, and supplied variants"
          title="Supplier directory"
        />
        <Table
          columns={['Supplier', 'Contact', 'Lead time', 'MOQ', 'Open POs', 'Status']}
          rows={data.suppliers.map((supplier) => [
            <button className="text-left" key="supplier" onClick={() => setSelectedID(supplier.id)}>
              <strong>{supplier.name}</strong>
              <small>{supplier.email}</small>
            </button>,
            supplier.contact,
            `${supplier.leadTime} days`,
            supplier.moq,
            data.purchaseOrders.filter(
              (po) => po.supplier === supplier.name && po.status !== 'received',
            ).length,
            <Status key="status" value="Active" />,
          ])}
        />
      </section>
      <aside className="surface self-start p-5">
        <p className="text-xs font-medium text-teal-700">Supplier profile</p>
        <h2 className="mt-2 text-lg font-semibold tracking-[-0.02em]">
          {data.suppliers.find((item) => item.id === selectedID)?.name}
        </h2>
        <dl className="mt-5 space-y-4 text-sm">
          <Detail
            label="Lead time"
            value={`${data.suppliers.find((item) => item.id === selectedID)?.leadTime ?? 0} days`}
          />
          <Detail
            label="Minimum order"
            value={`${data.suppliers.find((item) => item.id === selectedID)?.moq ?? 0} units`}
          />
          <Detail label="On-time delivery" value="92% · Demo metric" />
          <Detail label="Supplied variants" value="6 active SKUs" />
        </dl>
        <button className="secondary-button mt-6 w-full justify-center">
          View supplied variants
        </button>
      </aside>
    </div>
  )
}
