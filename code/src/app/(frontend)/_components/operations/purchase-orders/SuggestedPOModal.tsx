import { useState } from 'react'
import { AlertTriangle, ArrowRight, Check } from 'lucide-react'
import { human } from '../WorkspacePrimitives'
import { Detail } from '../shared/FormFields'
import { OperationsModal } from '../OperationsModal'

type SuggestionFlow = 'suggestion' | 'draft' | 'pending' | 'approved' | 'sent'

export function useSuggestedPO() {
  const [sku, setSku] = useState<string | null>(null)
  const [flow, setFlow] = useState<SuggestionFlow>('suggestion')
  return { open: setSku, dialog: sku === null ? null : <SuggestedPOModal flow={flow} onClose={() => setSku(null)} onFlow={setFlow} sku={sku} /> }
}

export function SuggestedPOModal({
  sku,
  flow,
  onFlow,
  onClose,
}: {
  sku: string
  flow: 'suggestion' | 'draft' | 'pending' | 'approved' | 'sent'
  onFlow: (value: 'suggestion' | 'draft' | 'pending' | 'approved' | 'sent') => void
  onClose: () => void
}) {
  const order = ['suggestion', 'draft', 'pending', 'approved', 'sent'] as const
  const next = order[Math.min(order.indexOf(flow) + 1, order.length - 1)]
  const labels = {
    suggestion: 'Create draft PO',
    draft: 'Submit for approval',
    pending: 'Approve as manager',
    approved: 'Mark as sent',
    sent: 'Sent to supplier (Demo)',
  }
  return (
    <OperationsModal
      onClose={onClose}
      subtitle="No order is sent without manager approval"
      title="Replenishment suggestion"
    >
      <div className="prototype-warning mb-5">
        <AlertTriangle size={17} />
        <div>
          <strong>Demo workflow</strong>
          <p>This prototype does not contact a supplier.</p>
        </div>
      </div>
      <div className="rounded-xl bg-slate-50 p-4">
        <p className="text-xs font-medium text-slate-400">Variant</p>
        <p className="mt-1 font-semibold">{sku}</p>
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <Detail label="Available" value="2 units" />
          <Detail label="Inbound" value="0 units" />
          <Detail label="Lead time" value="12 days" />
          <Detail label="Supplier MOQ" value="24 units" />
        </dl>
      </div>
      <div className="mt-6">
        <label className="form-label" htmlFor="suggested-qty">
          Suggested quantity
        </label>
        <input className="field" defaultValue="24" id="suggested-qty" inputMode="numeric" />
        <p className="form-hint">
          Editable before submission. Suggestion includes MOQ and outstanding POs.
        </p>
      </div>
      <div className="mt-6 space-y-3">
        {order.slice(1).map((step, index) => (
          <div className="flex items-center gap-3 text-sm" key={step}>
            <span
              className={`grid size-7 place-items-center rounded-full ${order.indexOf(flow) > index ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-400'}`}
            >
              {order.indexOf(flow) > index ? <Check size={13} /> : index + 1}
            </span>
            <span className={flow === step ? 'font-semibold text-slate-950' : 'text-slate-500'}>
              {human(step)}
            </span>
          </div>
        ))}
      </div>
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose}>
          Close
        </button>
        <button className="primary-button" disabled={flow === 'sent'} onClick={() => onFlow(next)}>
          {labels[flow]} <ArrowRight size={15} />
        </button>
      </div>
    </OperationsModal>
  )
}
