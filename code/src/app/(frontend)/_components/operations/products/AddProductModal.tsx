import { useWorkspace } from '../shared/WorkspaceContext'
import { OperationsModal } from '../OperationsModal'
import { AddProductForm } from './AddProductForm'

export function AddProductModal({ onClose }: { onClose: () => void }) {
  const { data, showNotice } = useWorkspace()
  return (
    <OperationsModal onClose={onClose} subtitle="Create a clothing style, then add its size and color variants" title="Add product">
      <AddProductForm data={data} onClose={onClose} onComplete={showNotice} />
    </OperationsModal>
  )
}
