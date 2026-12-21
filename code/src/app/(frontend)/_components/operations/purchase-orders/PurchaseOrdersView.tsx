import { useState } from 'react'
import { ArrowRight, Check, CircleDollarSign, Plus, Send, X } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { formatDate, human, Status, Table } from '../WorkspacePrimitives'
import { Segmented, Toolbar } from '../shared/WorkspaceLists'
import { money } from '../shared/workspace-labels'

export function PurchaseOrdersView({
  data,
  onNew,
  role,
  onLandedCost,
  onNotice,
  readOnly,
}: {
  data: OperationsData
  onNew: () => void
  role: string
  onLandedCost: (po: OperationsData['purchaseOrders'][number]) => void
  onNotice: (message: string) => void
  readOnly: boolean
}) {
  const [selectedID, setSelectedID] = useState(data.purchaseOrders[0]?.id ?? '')
  const [localStatus, setLocalStatus] = useState<Record<string, string>>({})
  const selected = data.purchaseOrders.find((po) => po.id === selectedID) ?? data.purchaseOrders[0]
  const status = selected ? (localStatus[selected.id] ?? selected.status) : ''
  const canApprove = !readOnly && role === 'administrator'
  return (
    <div className="grid gap-6 xl:grid-cols-[.9fr_1.1fr]">
      <section className="surface self-start">
        <Toolbar>
          <Segmented options={['All', 'Approval', 'Inbound']} value="All" onChange={() => {}} />
          {!readOnly && (
            <button className="secondary-button" onClick={onNew}>
              <Plus size={15} /> New draft
            </button>
          )}
        </Toolbar>
        <div className="divide-y divide-slate-100">
          {data.purchaseOrders.map((po) => (
            <button
              className={`po-list-row ${selected?.id === po.id ? 'po-list-row-active' : ''}`}
              key={po.id}
              onClick={() => setSelectedID(po.id)}
            >
              <div className="min-w-0 flex-1 text-left">
                <strong>{po.number}</strong>
                <small>
                  {po.supplier} · due {formatDate(po.expectedAt)}
                </small>
              </div>
              <div className="text-right">
                <Status value={localStatus[po.id] ?? po.status} />
                <small className="mt-1">{money(po.baseCost + po.additionalCost)}</small>
              </div>
            </button>
          ))}
        </div>
      </section>
      {selected && (
        <section className="surface">
          <div className="border-b border-slate-100 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-[-0.02em]">{selected.number}</h2>
                  <Status value={status} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {selected.supplier} · expected {formatDate(selected.expectedAt)}
                </p>
              </div>
              {!readOnly && (
                <button className="secondary-button" onClick={() => onLandedCost(selected)}>
                  <CircleDollarSign size={15} /> Landed cost
                </button>
              )}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-1">
              {[
                'draft',
                'pending-approval',
                'approved',
                'sent',
                'partially-received',
                'received',
              ].map((step, index, all) => (
                <div className="flex items-center" key={step}>
                  <span className={`po-step ${step === status ? 'po-step-active' : ''}`}>
                    {human(step)}
                  </span>
                  {index < all.length - 1 && (
                    <ArrowRight className="mx-1 text-slate-300" size={13} />
                  )}
                </div>
              ))}
            </div>
          </div>
          <Table
            columns={['Variant', 'Ordered', 'Received', 'Outstanding', 'Unit cost', 'Est. landed']}
            rows={selected.items.map((item) => [
              <strong key="variant">{item.variant}</strong>,
              item.ordered,
              item.received,
              item.outstanding,
              money(item.unitCost),
              money(item.estimatedLandedUnitCost),
            ])}
          />
          <div className="border-t border-slate-100 p-5">
            <h3 className="text-sm font-semibold">Approval history</h3>
            <div className="mt-3 flex gap-3 text-xs text-slate-500">
              <span className="grid size-7 place-items-center rounded-full bg-emerald-50 text-emerald-700">
                <Check size={13} />
              </span>
              <p className="leading-5">
                Draft prepared by Lena Garcia. Manager decision is required before sending.
              </p>
            </div>
            {canApprove && ['pending-approval', 'draft'].includes(status) && (
              <div className="mt-5 flex justify-end gap-2">
                <button
                  className="secondary-button text-red-700"
                  onClick={() => {
                    setLocalStatus({ ...localStatus, [selected.id]: 'rejected' })
                    onNotice(`${selected.number} rejected in demo workflow. Reason captured.`)
                  }}
                >
                  <X size={15} /> Reject
                </button>
                <button
                  className="primary-button"
                  onClick={() => {
                    setLocalStatus({ ...localStatus, [selected.id]: 'approved' })
                    onNotice(`${selected.number} approved. It can now be sent.`)
                  }}
                >
                  <Check size={15} /> Approve order
                </button>
              </div>
            )}
            {canApprove && status === 'approved' && (
              <div className="mt-5 flex justify-end">
                <button
                  className="primary-button"
                  onClick={() => {
                    setLocalStatus({ ...localStatus, [selected.id]: 'sent' })
                    onNotice(`${selected.number} marked Sent in demo workflow.`)
                  }}
                >
                  <Send size={15} /> Mark as sent
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
