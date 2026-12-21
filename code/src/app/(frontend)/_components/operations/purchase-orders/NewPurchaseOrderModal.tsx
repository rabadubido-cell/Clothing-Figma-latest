import { AlertTriangle } from 'lucide-react'
import { SelectField, TextField } from '../shared/FormFields'
import { DemoFormModal, type DemoFormProps } from '../shared/DemoFormModal'

export function NewPurchaseOrderModal(props: DemoFormProps) {
  return (
    <DemoFormModal
      {...props}
      title={'Create purchase-order draft'}
      subtitle={'Drafts require manager approval before sending'}
      success={'Purchase-order draft created for manager review.'}
      submitLabel="Save draft"
    >
      <TextField defaultValue="PO-2026-032" label="PO number" />
      <SelectField
        label="Supplier"
        options={['North Loom Manufacturing', 'Harbor Stitch Works']}
      />
      <TextField defaultValue="ERT-S-BLK · 24 units" label="Line item" />
      <TextField defaultValue="Nov 30, 2026" label="Expected delivery" />
      <div className="prototype-warning">
        <AlertTriangle size={17} />
        <div>
          <strong>Draft only</strong>
          <p>
            The supplier will not receive this order until a manager approves and sends it.
          </p>
        </div>
      </div>
    </DemoFormModal>
  )
}
