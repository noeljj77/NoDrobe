import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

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
 * On phones it can be dragged down to close; on wide screens it becomes a centred dialog.
 */
export function BottomSheet({ open, onClose, title, children, footer }: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // showModal focuses the close button; prefer a field marked data-autofocus, or else the sheet itself.
      ;(dialog.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current)?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  // Drag the top of the sheet down to close it, as on iPhone.
  const drag = useRef<{ y: number; at: number } | null>(null)
  const slide = (y: number, ms: number) => {
    if (!panel.current) return
    panel.current.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.32, 0.72, 0, 1)` : 'none'
    panel.current.style.transform = y ? `translateY(${y}px)` : ''
  }
  const onDragStart = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    if (panel.current) panel.current.style.animation = 'none'
    drag.current = { y: e.clientY, at: e.timeStamp }
  }
  const onDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) slide(Math.max(0, e.clientY - drag.current.y), 0)
  }
  const onDragEnd = (e: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start) return
    drag.current = null
    const moved = e.clientY - start.y
    const speed = moved / Math.max(1, e.timeStamp - start.at)
    if (e.type === 'pointerup' && (moved > 120 || (moved > 24 && speed > 0.6))) {
      slide(panel.current?.offsetHeight ?? 600, 220)
      setTimeout(onClose, 200)
    } else slide(0, 280)
  }
  useEffect(() => {
    if (open && panel.current) panel.current.style.cssText = ''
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
      <div ref={panel} tabIndex={-1} className="flex outline-none max-h-[92dvh] animate-sheet-up flex-col [--c-field:var(--c-fill)] rounded-t-[var(--radius-sheet)] bg-surface shadow-sheet md:animate-pop md:rounded-[var(--radius-sheet)]">
        <div className="touch-none md:touch-auto" onPointerDown={onDragStart} onPointerMove={onDrag} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
          <div className="mx-auto mt-[6px] h-[5px] w-9 rounded-full bg-muted/40 md:hidden" aria-hidden />
          <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center px-3 pt-1 pb-2">
            <h2 className="col-start-2 text-center text-[17px] leading-snug font-semibold tracking-[-0.01em]">{title}</h2>
            <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 items-center justify-center active:opacity-50">
              <span className="flex size-[30px] items-center justify-center rounded-full bg-fill text-muted">
                <X className="size-4" strokeWidth={2.5} aria-hidden />
              </span>
            </button>
          </div>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="border-t border-line px-5 pt-3 pb-[max(env(safe-area-inset-bottom),12px)]">{footer}</div>}
      </div>
    </dialog>
  )
}
