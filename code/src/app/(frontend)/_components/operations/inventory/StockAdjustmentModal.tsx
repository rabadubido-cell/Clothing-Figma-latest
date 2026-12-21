import { TextField } from '../shared/FormFields'
import { DemoFormModal, type DemoFormProps } from '../shared/DemoFormModal'

export function StockAdjustmentModal(props: DemoFormProps) {
  return (
    <DemoFormModal
      {...props}
      title={'Record stock adjustment'}
      subtitle={'A reason and audit reference are required'}
      success={'Stock adjustment recorded in the demo workflow.'}
    >
      <TextField defaultValue="ERT-M-BLK" label="Variant SKU" />
      <TextField defaultValue="-1" label="Quantity change" />
      <label>
        <span className="form-label">Reason</span>
        <textarea className="field min-h-28 py-3" defaultValue="Damaged during cycle count" />
      </label>
      <TextField defaultValue="ADJ-2026-031" label="Audit reference" />
    </DemoFormModal>
  )
}
