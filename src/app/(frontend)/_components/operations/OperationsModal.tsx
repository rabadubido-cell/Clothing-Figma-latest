'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X as IconX, LoaderCircle } from 'lucide-react'

type OperationsModalSize = 'compact' | 'wide' | 'default'

type OperationsModalProps = {
  isOpen: boolean
  title: string
  subtitle?: string
  size?: OperationsModalSize
  onClose: () => void
  onSave?: () => void
  // Children should be the form/content
  children: React.ReactNode
}

export function OperationsModal({
  isOpen,
  title,
  subtitle,
  size = 'default',
  onClose,
  onSave,
  children,
}: OperationsModalProps) {
  const [hasOpened, setHasOpened] = useState(false)
  const modalRef = useRef<HTMLDivElement>(null)
  const [modalStack, setModalStack] = useState<(string | null)[]>([])
  const modalId = `operations-modal-${Math.random().toString(36).slice(2, 9)}`

  useEffect(() => {
    if (!isOpen) return

    // Track opened modals for nested modal handling
    setHasOpened(true)
    setModalStack(prev => [...prev, modalId])

    // Focus management
    const modal = modalRef.current as HTMLElement | null
    if (modal) {
      const focusableElements = modal.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      const firstFocusable = focusableElements[0] as HTMLElement | null

      if (firstFocusable) {
        firstFocusable.focus()
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Close only if this is the topmost modal
        if (modalStack[modalStack.length - 1] === modalId) {
          onClose()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', (e) => {
      const modal = modalRef.current as HTMLElement | null
      if (modal && !modal.contains(e.target as Node)) {
        onClose()
      }
    })

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', (e) => {
        const modal = modalRef.current as HTMLElement | null
        if (modal && !modal.contains(e.target as Node)) {
          onClose()
        }
      })
    }
  }, [isOpen, onClose, modalId, modalStack])

  useEffect(() => {
    if (!isOpen) return

    // Clean up modal stack on close
    setModalStack(prev => prev.filter(id => id !== modalId))

    return () => {
      // Focus return handled by caller
    }
  }, [isOpen, onClose])

  // Determine card width based on size
  const sizeStyles: Record<OperationsModalSize, string> = {
    compact: 'max-w-sm',
    default: 'max-w-md',
    wide: 'max-w-lg',
  }

  return (
    <div
      ref={modalRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 transition-opacity"
      aria-modal={true}
      aria-labelledby={`modal-title-${modalId}`}
    >
      {/* Dim background */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
        onClick={isOpen ? undefined : undefined}
      />

      {/* Modal card */}
      <div
        ref={modalRef}
        className={`fixed items-center justify-center overflow-y-auto bg-white rounded-2xl shadow-lg ${sizeStyles[size]} w-full max-w-full pt-4 pb-4 px-4 ${
          size === 'compact' ? 'px-4' : size === 'wide' ? 'px-6' : 'px-4'
        }`}
        id={`modal-title-${modalId}`}
        role="dialog"
        aria-modal={true}
        aria-labelledby={`modal-title-${modalId}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-900 text-lg" id={`modal-title-${modalId}`}>
            {title}
          </h2>

          {subtitle ? (
            <p className="text-sm text-slate-500">{subtitle}</p>
          ) : null}

          {/* Close button */}
          <button
            aria-label="Close modal"
            onClick={onClose}
            className="self-center rounded-full p-1 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            type="button"
          >
            <IconX className="h-5 w-5" />
          </button>
        </div>

        {/* Body - children form/content */}
        <div className="pt-4">
          {children}
        </div>

        {/* Footer - actions */}
        {isOpen && !onSave ? (
          <div className="mt-6 flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Cancel
            </button>
            {/* Primary action - if onSave provided, show Save instead of a generic primary */}
            {onSave ? (
              <button
                type="button"
                onClick={onSave}
                className="flex-1 rounded-md border border-primary bg-primary/10 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Save changes
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}