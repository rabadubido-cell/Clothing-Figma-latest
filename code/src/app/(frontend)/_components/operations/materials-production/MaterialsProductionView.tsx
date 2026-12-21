import { useState } from 'react'
import { ArrowRight, Check, Plus } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { formatDate, human, SectionHeading, Status, Table } from '../WorkspacePrimitives'

export function MaterialsProductionView({
  data,
  onAddMaterial,
  onNotice,
  readOnly,
}: {
  data: OperationsData
  onAddMaterial: () => void
  onNotice: (message: string) => void
  readOnly: boolean
}) {
  const [selectedID, setSelectedID] = useState(data.workOrders[0]?.id ?? '')
  const [stage, setStage] = useState<string>(
    data.workOrders.find((item) => item.id === selectedID)?.stage ?? 'planned',
  )
  const selected = data.workOrders.find((item) => item.id === selectedID) ?? data.workOrders[0]
  const stages = ['planned', 'cutting', 'sewing', 'finishing', 'ready-to-receive']
  return (
    <div className="space-y-6">
      <section className="surface">
        <SectionHeading
          action={
            !readOnly ? (
              <button className="primary-button" onClick={onAddMaterial}>
                <Plus size={15} /> Add material
              </button>
            ) : undefined
          }
          subtitle="Fabric, trims, and packaging available for production"
          title="Raw materials"
        />
        <Table
          columns={['Material', 'Type', 'On hand', 'Reserved', 'Available', 'Reorder at', 'Status']}
          rows={data.materials.map((item) => [
            <div key="material">
              <strong>{item.name}</strong>
              <small>{item.code}</small>
            </div>,
            human(item.type),
            `${item.onHand} ${human(item.unit)}`,
            item.reserved,
            item.available,
            item.reorderPoint,
            <Status
              key="status"
              value={item.available <= item.reorderPoint ? 'Low stock' : 'Healthy'}
            />,
          ])}
        />
      </section>
      <div className="grid gap-6 xl:grid-cols-[.92fr_1.08fr]">
        <section className="surface self-start">
          <SectionHeading subtitle="Open production work" title="Work orders" />
          <div className="divide-y divide-slate-100">
            {data.workOrders.map((workOrder) => (
              <button
                className={`work-order-row ${selected?.id === workOrder.id ? 'work-order-row-active' : ''}`}
                key={workOrder.id}
                onClick={() => {
                  setSelectedID(workOrder.id)
                  setStage(workOrder.stage)
                }}
              >
                <div className="min-w-0 flex-1 text-left">
                  <strong>
                    {workOrder.number} · {workOrder.product}
                  </strong>
                  <small>
                    {workOrder.quantity} units · due {formatDate(workOrder.expectedCompletion)}
                  </small>
                </div>
                <Status value={workOrder.stage} />
              </button>
            ))}
          </div>
        </section>
        {selected && (
          <section className="surface">
            <SectionHeading
              action={<Status value={stage} />}
              subtitle={`${selected.number} · ${selected.quantity} units · ${selected.location}`}
              title={selected.product}
            />
            <div className="px-5 pb-5">
              <div className="stage-flow">
                {stages.map((item, index) => {
                  const current = stages.indexOf(stage)
                  return (
                    <button
                      className={index <= current ? 'stage-complete' : ''}
                      disabled={readOnly}
                      key={item}
                      onClick={() => setStage(item)}
                    >
                      <span>{index < current ? <Check size={13} /> : index + 1}</span>
                      <small>{human(item)}</small>
                    </button>
                  )
                })}
              </div>
              <h3 className="mt-7 text-sm font-semibold text-slate-900">Material allocation</h3>
              <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {selected.allocations.map((allocation) => (
                  <div
                    className="flex items-center gap-4 px-3 py-3 text-sm"
                    key={allocation.material}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {allocation.material}
                    </span>
                    <span className="tabular text-slate-500">
                      {allocation.allocated} / {allocation.required}
                    </span>
                    <Status
                      value={allocation.allocated >= allocation.required ? 'Allocated' : 'Short'}
                    />
                  </div>
                ))}
              </div>
              {!readOnly && (
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    className="secondary-button"
                    onClick={() => onNotice('Materials allocated in demo workflow.')}
                  >
                    Allocate materials
                  </button>
                  <button
                    className="primary-button"
                    onClick={() => {
                      setStage('ready-to-receive')
                      onNotice('Work order progressed to Ready to Receive.')
                    }}
                  >
                    Progress stage <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
