import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { NumberField } from '../shared/FormFields'
import { money } from '../shared/workspace-labels'
import { OperationsModal } from '../OperationsModal'

export function LandedCostModal({
  po,
  onClose,
  onComplete,
}: {
  po: OperationsData['purchaseOrders'][number]
  onClose: () => void
  onComplete: (message: string) => void
}) {
  const [shipping, setShipping] = useState(Math.round(po.baseCost * 0.08))
  const [customs, setCustoms] = useState(Math.round(po.baseCost * 0.04))
  const handling = Math.round(po.baseCost * 0.02)
  const totalUnits = po.items.reduce((sum, item) => sum + item.ordered, 0) || 1
  const added = shipping + customs + handling
  return (
    <OperationsModal
      onClose={onClose}
      subtitle={`${po.number} · estimates until confirmed`}
      title="Allocate landed cost"
    >
      <div className="prototype-warning mb-5">
        <AlertTriangle size={17} />
        <div>
          <strong>Estimated values</strong>
          <p>No accounting integration is connected.</p>
        </div>
      </div>
      <div className="space-y-4">
        <NumberField label="Base item cost" onChange={() => {}} readOnly value={po.baseCost} />
        <NumberField label="Shipping" onChange={setShipping} value={shipping} />
        <NumberField label="Tariffs & customs" onChange={setCustoms} value={customs} />
        <NumberField label="Handling" onChange={() => {}} readOnly value={handling} />
      </div>
      <div className="mt-6 rounded-xl bg-slate-950 p-4 text-white">
        <p className="text-xs text-slate-400">Estimated additional cost</p>
        <p className="mt-1 text-2xl font-semibold tabular">{money(added)}</p>
        <p className="mt-2 text-xs text-slate-400">
          {money(added / totalUnits)} allocated per ordered unit · weighted by quantity
        </p>
      </div>
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose}>
          Cancel
        </button>
        <button
          className="primary-button"
          onClick={() => {
            onComplete(`Estimated landed costs allocated to ${po.number}.`)
            onClose()
          }}
        >
          Apply estimate
        </button>
      </div>
    </OperationsModal>
  )
}
