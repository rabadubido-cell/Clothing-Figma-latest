import { ArrowRight, Check, Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { OperationsModal } from '../OperationsModal'

export function TransferModal({
  data,
  onClose,
  onComplete,
}: {
  data: Pick<OperationsData, 'locations' | 'variants'>
  onClose: () => void
  onComplete: (message: string) => void
}) {
  const { locations, variants } = data
  const [step, setStep] = useState(1)
  const [source, setSource] = useState(locations[0]?.id ?? '')
  const [destination, setDestination] = useState(locations[1]?.id ?? '')
  const [lines, setLines] = useState([{ id: 0, sku: variants[0]?.sku ?? '', quantity: '6' }])
  const canTransfer = locations.length > 1 && variants.length > 0
  const validLines = lines.every(({ sku, quantity }) => sku && Number.isSafeInteger(Number(quantity)) && Number(quantity) > 0)
  const locationName = (id: string) => locations.find((location) => location.id === id)?.name

  return (
    <OperationsModal
      onClose={onClose}
      subtitle="Preview a route and its items. This demo does not move stock or save a transfer."
      title="Create stock transfer"
    >
      {!canTransfer ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          {locations.length < 2 ? 'Transfers require two inventory locations.' : 'Transfers require at least one variant.'}
        </p>
      ) : (
        <form onSubmit={(event) => {
          event.preventDefault()
          if (step < 3) setStep(step + 1)
          else {
            onComplete('Demo transfer reviewed. No inventory was moved.')
            onClose()
          }
        }}>
          <ol aria-label="Transfer steps" className="grid grid-cols-3 gap-2">
            {['Route', 'Items', 'Review'].map((label, index) => (
              <li
                aria-current={step === index + 1 ? 'step' : undefined}
                className={`flex items-center gap-2 text-sm font-medium ${step >= index + 1 ? 'text-teal-800' : 'text-slate-600'}`}
                key={label}
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100">
                  {step > index + 1 ? <Check size={14} aria-hidden="true" /> : index + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>
          {step === 1 && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <label>
                <span className="form-label">Source location</span>
                <select className="field min-h-11" value={source} onChange={(event) => {
                  const next = event.target.value
                  setSource(next)
                  if (next === destination) setDestination(source)
                }}>
                  {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                </select>
              </label>
              <label>
                <span className="form-label">Destination location</span>
                <select className="field min-h-11" value={destination} onChange={(event) => setDestination(event.target.value)}>
                  {locations.filter((location) => location.id !== source).map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                </select>
              </label>
            </div>
          )}
          {step === 2 && (
            <div className="mt-6 space-y-3">
              {lines.map((line, index) => (
                <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 p-3" key={line.id}>
                  <label className="min-w-28 flex-1">
                    <span className="form-label">Variant {index + 1}</span>
                    <select className="field min-h-11" value={line.sku} onChange={(event) => setLines(lines.map((item) => item.id === line.id ? { ...item, sku: event.target.value } : item))}>
                      {variants.map((variant) => <option key={variant.id}>{variant.sku}</option>)}
                    </select>
                  </label>
                  <label className="w-24">
                    <span className="form-label">Quantity</span>
                    <input className="field min-h-11" min={1} required type="number" value={line.quantity} onChange={(event) => setLines(lines.map((item) => item.id === line.id ? { ...item, quantity: event.target.value } : item))} />
                  </label>
                  {lines.length > 1 && (
                    <button aria-label={`Remove variant ${index + 1}`} className="icon-button size-11" onClick={() => setLines(lines.filter((item) => item.id !== line.id))} type="button">
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              <button className="secondary-button min-h-11" onClick={() => setLines([...lines, { id: Math.max(...lines.map((line) => line.id)) + 1, sku: variants[0].sku, quantity: '1' }])} type="button">
                <Plus size={15} aria-hidden="true" /> Add another variant
              </button>
            </div>
          )}
          {step === 3 && (
            <dl className="mt-6 space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
              <div>
                <dt className="font-medium">Route</dt>
                <dd>{locationName(source)} → {locationName(destination)}</dd>
              </div>
              <div>
                <dt className="font-medium">Items</dt>
                <dd><ul>{lines.map((line) => <li key={line.id}>{line.sku} · {line.quantity} units</li>)}</ul></dd>
              </div>
            </dl>
          )}
          <div className="drawer-actions">
            <button className="secondary-button" onClick={step === 1 ? onClose : () => setStep(step - 1)} type="button">
              {step === 1 ? 'Cancel' : 'Back'}
            </button>
            <button className="primary-button" disabled={step === 2 && !validLines} type="submit">
              {step < 3 ? 'Continue' : 'Finish demo'} <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}
    </OperationsModal>
  )
}
