import { useWorkspace } from '../shared/WorkspaceContext'
import { OperationsModal } from '../OperationsModal'
import { AddVariantForm } from './AddVariantForm'

export function AddVariantModal({ onClose, productId }: { onClose: () => void; productId: string }) {
  const { data, showNotice } = useWorkspace()
  return (
    <OperationsModal onClose={onClose} subtitle="Create one size and color SKU with an independent stock balance" title="Add variant">
      <AddVariantForm data={data} onClose={onClose} onComplete={showNotice} productId={productId} />
    </OperationsModal>
  )
}
