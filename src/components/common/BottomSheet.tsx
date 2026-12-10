import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'

interface BottomSheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Sticky footer, typically the primary action. */
  footer?: ReactNode
}

/**
 * Mobile bottom sheet built on the native <dialog> element, which gives us
 * focus trapping, Escape-to-close and top-layer stacking for free.
 * On wide screens it becomes a centred dialog.
 */
export function BottomSheet({ open, onClose, title, children, footer }: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // showModal focuses the first control (the close button); prefer a field marked data-autofocus.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  // Prevent the page behind from scrolling while open (iOS rubber-banding).
  useEffect(() => {
    if (!open) return
    const prev = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = prev
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={(e) => {
        // The close event fires asynchronously; ignore it if the sheet was reopened in the meantime.
        if (!e.currentTarget.open) onClose()
      }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // Click on the backdrop (the dialog element itself, outside the panel) closes.
        if (e.target === e.currentTarget) onClose()
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none bg-transparent p-0 text-text backdrop:bg-black/40 backdrop:animate-fade-in md:m-auto md:max-w-lg"
    >
      <div className="flex max-h-[92dvh] animate-sheet-up flex-col rounded-t-[var(--radius-sheet)] bg-surface shadow-sheet md:animate-pop md:rounded-[var(--radius-sheet)]">
        <div className="mx-auto mt-[6px] h-[5px] w-9 rounded-full bg-muted/40 md:hidden" aria-hidden />
        <div className="flex items-center justify-between px-5 pt-2 pb-1">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
          <IconButton label="Close" onClick={onClose} className="-mr-2">
            <X className="size-5" strokeWidth={1.5} />
          </IconButton>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="border-t border-line px-5 pt-3 pb-[max(env(safe-area-inset-bottom),12px)]">{footer}</div>}
      </div>
    </dialog>
  )
}
