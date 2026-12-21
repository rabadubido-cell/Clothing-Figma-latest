import { OperationsModal } from '../OperationsModal'

export function OperationsConfirmation({
  title,
  subtitle,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string
  subtitle: string
  confirmLabel: string
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <OperationsModal compact onClose={onClose} subtitle={subtitle} title={title}>
      <div className="flex flex-wrap justify-end gap-2">
        <button className="secondary-button" onClick={onClose} type="button">
          Cancel
        </button>
        <button
          className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800"
          onClick={onConfirm}
          type="button"
        >
          {confirmLabel}
        </button>
      </div>
    </OperationsModal>
  )
}
