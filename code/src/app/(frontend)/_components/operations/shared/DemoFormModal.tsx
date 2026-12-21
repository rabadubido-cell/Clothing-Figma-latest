import { type ReactNode } from 'react'
import { OperationsModal } from '../OperationsModal'

export type DemoFormProps = {
  onClose: () => void
  onComplete: (message: string) => void
}

export function DemoFormModal({ title, subtitle, success, submitLabel = 'Save demo record', children, onClose, onComplete }: DemoFormProps & {
  title: string
  subtitle: string
  success: string
  submitLabel?: string
  children: ReactNode
}) {
  return (
    <OperationsModal onClose={onClose} subtitle={subtitle} title={title}>
      <div className="space-y-5">{children}</div>
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
        <button className="primary-button" onClick={() => { onComplete(success); onClose() }} type="button">
          {submitLabel}
        </button>
      </div>
    </OperationsModal>
  )
}
