import { useWorkspace } from '../shared/WorkspaceContext'
import { OperationsModal } from '../OperationsModal'
import { ArchiveProductPanel } from './ArchiveProductPanel'

export function ArchiveProductModal({ onClose, productId }: { onClose: () => void; productId: string }) {
  const { data, showNotice } = useWorkspace()
  return (
    <OperationsModal compact onClose={onClose} subtitle="Keep inventory history while removing a product from active use" title="Archive product">
      <ArchiveProductPanel data={data} onClose={onClose} onComplete={showNotice} productId={productId} />
    </OperationsModal>
  )
}
