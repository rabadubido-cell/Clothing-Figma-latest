import { OperationsConfirmation } from '../shared/OperationsConfirmation'

export function RemoveImageModal({ productName, onClose, onConfirm }: { productName: string; onClose: () => void; onConfirm: () => void }) {
  return (
    <OperationsConfirmation
      confirmLabel="Remove image"
      onClose={onClose}
      onConfirm={onConfirm}
      subtitle={`This image will no longer appear in the gallery for ${productName}.`}
      title="Remove product image?"
    />
  )
}
