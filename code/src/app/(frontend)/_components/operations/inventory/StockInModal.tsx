import { useWorkspace } from '../shared/WorkspaceContext'
import { OperationsModal } from '../OperationsModal'
import { StockInPanel } from './StockInPanel'

export function StockInModal({ onClose, productId, variantId }: { onClose: () => void; productId: string; variantId: string }) {
  const { data, showNotice } = useWorkspace()
  return (
    <OperationsModal compact onClose={onClose} subtitle="Increase a variant through an audited stock event" title="Stock in">
      <StockInPanel data={data} onClose={onClose} onComplete={showNotice} productId={productId} variantId={variantId} />
    </OperationsModal>
  )
}
