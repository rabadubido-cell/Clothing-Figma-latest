import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'

let openCards = 0
let previousOverflow = ''

export function OperationsModal({
  title,
  subtitle,
  children,
  onClose,
  compact,
  wide,
}: {
  title: string
  subtitle: string
  children: ReactNode
  onClose: () => void
  compact?: boolean
  wide?: boolean
}) {
  const titleId = useId()
  const subtitleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const startedOutside = useRef(false)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const opener = document.activeElement
    dialog.showModal()
    closeRef.current?.focus({ preventScroll: true })
    if (openCards++ === 0) {
      previousOverflow = document.documentElement.style.overflow
      document.documentElement.style.overflow = 'hidden'
    }
    return () => {
      dialog.close()
      if (--openCards === 0) document.documentElement.style.overflow = previousOverflow
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [])

  return (
    <dialog
      aria-describedby={subtitleId}
      aria-labelledby={titleId}
      className={`fixed inset-x-0 top-[var(--safe-area-top)] bottom-[var(--safe-area-bottom)] m-auto max-h-[calc(100dvh-var(--safe-area-top)-var(--safe-area-bottom)-2rem)] w-[calc(100%-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-950 shadow-2xl open:flex open:flex-col backdrop:bg-slate-950/45 ${wide ? 'max-w-5xl' : compact ? 'max-w-lg' : 'max-w-2xl'}`}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}
      onPointerDown={(event) => {
        startedOutside.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (startedOutside.current && event.target === event.currentTarget) onClose()
        startedOutside.current = false
      }}
      ref={dialogRef}
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight break-words" id={titleId}>
            {title}
          </h2>
          <p className="mt-1 text-sm leading-5 text-slate-600" id={subtitleId}>
            {subtitle}
          </p>
        </div>
        <button
          aria-label="Close dialog"
          className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          onClick={onClose}
          ref={closeRef}
          type="button"
        >
          <X aria-hidden="true" size={20} />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 [&_.primary-button]:min-h-11 [&_.secondary-button]:min-h-11">
        {children}
      </div>
    </dialog>
  )
}
