import { type OperationsData } from '@/backend/operations/data'
import { TextField } from '../shared/FormFields'
import { DemoFormModal, type DemoFormProps } from '../shared/DemoFormModal'

export function EditStyleModal({ product, ...props }: DemoFormProps & { product?: OperationsData['products'][number] }) {
  return (
    <DemoFormModal
      {...props}
      title={'Edit style'}
      subtitle={'Preview changes to this style. This demo does not save edits.'}
      success={'Demo style edit previewed. No changes were saved.'}
      submitLabel="Finish demo"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField defaultValue={product?.name ?? ''} label="Product name" />
        <TextField defaultValue={product?.styleCode ?? ''} label="Style code" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextField defaultValue={product?.category ?? ''} label="Category" />
        <TextField defaultValue={product?.season ?? ''} label="Season" />
      </div>
      <label>
        <span className="form-label">Description</span>
        <textarea className="field min-h-28 py-3" defaultValue={product?.description} />
      </label>
    </DemoFormModal>
  )
}
