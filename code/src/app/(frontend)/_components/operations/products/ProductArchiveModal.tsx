import { useWorkspace } from '../shared/WorkspaceContext'
import { OperationsModal } from '../OperationsModal'
import { ProductArchivePanel } from './ProductArchivePanel'

export function ProductArchiveModal({ onClose }: { onClose: () => void }) {
  const { data, role, showNotice } = useWorkspace()
  return (
    <OperationsModal onClose={onClose} subtitle="Archived products stay out of the active catalog" title="Product archive">
      <ProductArchivePanel data={data} onClose={onClose} onComplete={showNotice} role={role} />
    </OperationsModal>
  )
}
