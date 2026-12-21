import { AlertTriangle } from 'lucide-react'
import { SelectField, TextField } from '../shared/FormFields'
import { DemoFormModal, type DemoFormProps } from '../shared/DemoFormModal'

export function CycleCountModal(props: DemoFormProps) {
  return (
    <DemoFormModal
      {...props}
      title={'Start cycle count'}
      subtitle={'Count a location without silently overwriting stock'}
      success={'Cycle count started for Manila Main Warehouse.'}
    >
      <SelectField
        label="Location"
        options={['Manila Main Warehouse', 'Cebu Fulfillment Partner']}
      />
      <SelectField
        label="Count scope"
        options={['All variants', 'Selected zone', 'Selected SKU']}
      />
      <TextField defaultValue="CC-2026-011" label="Count reference" />
      <div className="prototype-warning">
        <AlertTriangle size={17} />
        <div>
          <strong>Event-based stock control</strong>
          <p>
            Submitting a count creates variance transactions; it does not silently replace
            stock.
          </p>
        </div>
      </div>
    </DemoFormModal>
  )
}
