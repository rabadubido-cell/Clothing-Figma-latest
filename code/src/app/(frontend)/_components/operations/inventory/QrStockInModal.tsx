import { useWorkspace } from '../shared/WorkspaceContext'
import { OperationsModal } from '../OperationsModal'
import { QrStockInPanel } from './QrStockInPanel'

export function QrStockInModal({ onClose }: { onClose: () => void }) {
  const { showNotice } = useWorkspace()
  return (
    <OperationsModal compact onClose={onClose} subtitle="Read product, variant, quantity, and size from a box label" title="QR stock in">
      <QrStockInPanel onClose={onClose} onComplete={showNotice} />
    </OperationsModal>
  )
}
