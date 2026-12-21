import { OperationsConfirmation } from '../shared/OperationsConfirmation'

export function DeleteArchivedProductModal({ productName, onClose, onConfirm }: { productName: string; onClose: () => void; onConfirm: () => void }) {
  return (
    <OperationsConfirmation
      confirmLabel="Delete permanently"
      onClose={onClose}
      onConfirm={onConfirm}
      subtitle="This cannot be undone. Deletion only succeeds if no variants or inventory history depend on the product."
      title={`Permanently delete ${productName}?`}
    />
  )
}
