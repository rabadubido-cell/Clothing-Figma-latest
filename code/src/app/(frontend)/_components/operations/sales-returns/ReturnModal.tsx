import { useState } from 'react'
import { SelectField } from '../shared/FormFields'
import { OperationsModal } from '../OperationsModal'

export function ReturnModal({
  reference,
  onClose,
  onComplete,
}: {
  reference: string
  onClose: () => void
  onComplete: (message: string) => void
}) {
  const [condition, setCondition] = useState('Sellable')
  return (
    <OperationsModal
      onClose={onClose}
      subtitle={`${reference} · Demo return workflow`}
      title="Process return"
    >
      <div className="mt-2">
        <label className="form-label">Item condition</label>
        <div className="grid grid-cols-2 gap-2">
          {['Sellable', 'Needs inspection', 'Damaged', 'Wrong item'].map((item) => (
            <button
              className={`choice-button ${condition === item ? 'choice-button-active' : ''}`}
              key={item}
              onClick={() => setCondition(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        <SelectField
          label="Destination location"
          options={
            condition === 'Sellable' ? ['Manila Main Warehouse'] : ['Returns Processing Hub']
          }
        />
      </div>
      <div className="mt-5 rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-600">
        {condition === 'Sellable'
          ? 'This item will increase sellable available inventory after confirmation.'
          : 'This item will not increase sellable inventory until inspection is completed.'}
      </div>
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose}>
          Cancel
        </button>
        <button
          className="primary-button"
          onClick={() => {
            onComplete(
              `${reference} return routed to ${condition === 'Sellable' ? 'sellable stock' : 'returns processing'}.`,
            )
            onClose()
          }}
        >
          Confirm return
        </button>
      </div>
    </OperationsModal>
  )
}
