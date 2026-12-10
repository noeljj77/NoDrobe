import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Undo2 } from 'lucide-react'
import { Button } from '@/components/common'
import { paintStroke } from '@/services/image/maskTools'
import type { CutoutMask } from '@/services/image/removeBackground'
import type { ProcessedPhoto } from '@/services/image/processPhoto'
import { cn } from '@/utils/cn'

interface CutoutTouchUpProps {
  plain: ProcessedPhoto
  outline: CutoutMask
  title?: string
  busy?: boolean
  onCancel: () => void
  onDone: (outline: CutoutMask) => void
}

const MAX_UNDO = 20
/** Removed parts show dimmed, so the owner can still see what to bring back. */
const DIM = 0.28

/**
 * Touch up a cut-out by hand: paint with a finger to erase bits of background the model kept,
 * or to restore parts of the garment it dropped. Works on the outline at the model's size; the
 * cut-out is composed again from it afterwards.
 */
export function CutoutTouchUp({ plain, outline, title = 'Touch up', busy, onCancel, onDone }: CutoutTouchUpProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const photo = useRef<ImageData | null>(null)
  const mask = useRef<Uint8Array>(new Uint8Array(outline.data))
  const view = useRef<ImageData | null>(null)
  const undo = useRef<Uint8Array[]>([])
  const last = useRef<{ x: number; y: number } | null>(null)
  const [keep, setKeep] = useState(false)
  const [size, setSize] = useState(28)
  const [canUndo, setCanUndo] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number; r: number } | null>(null)
  const { width, height } = outline

  /** Redraw part of the view: garment as it is, removed parts dimmed. */
  const draw = useCallback(
    (x = 0, y = 0, w = width, h = height) => {
      const ctx = canvasRef.current?.getContext('2d')
      const src = photo.current
      const out = view.current
      if (!ctx || !src || !out) return
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) {
          const i = yy * width + xx
          const a = mask.current[i]! / 255
          const k = a + (1 - a) * DIM
          out.data[i * 4] = src.data[i * 4]! * k
          out.data[i * 4 + 1] = src.data[i * 4 + 1]! * k
          out.data[i * 4 + 2] = src.data[i * 4 + 2]! * k
          out.data[i * 4 + 3] = 255
        }
      }
      ctx.putImageData(out, 0, 0, x, y, w, h)
    },
    [width, height],
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { photoPixels } = await import('@/services/image/removeBackground')
      const pixels = await photoPixels(plain.full)
      if (cancelled) return
      // The photo is resized the same way the model saw it, so sizes match the outline.
      photo.current = pixels
      view.current = new ImageData(width, height)
      draw()
    })()
    return () => {
      cancelled = true
    }
  }, [plain.full, width, height, draw])

  const toMask = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const scale = width / rect.width
    return {
      x: (e.clientX - rect.left) * scale,
      y: (e.clientY - rect.top) * scale,
      radius: (size / 2) * scale,
      css: { x: e.clientX - rect.left, y: e.clientY - rect.top },
    }
  }

  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = toMask(e)
    setCursor({ ...p.css, r: size / 2 })
    if (!last.current) return
    const box = paintStroke(mask.current, width, height, last.current, p, p.radius, keep)
    last.current = { x: p.x, y: p.y }
    draw(box.x, box.y, box.w, box.h)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    undo.current = [...undo.current.slice(-(MAX_UNDO - 1)), new Uint8Array(mask.current)]
    setCanUndo(true)
    const p = toMask(e)
    last.current = { x: p.x, y: p.y }
    paint(e)
  }

  const onPointerUp = () => {
    last.current = null
    setCursor(null)
  }

  const stepBack = () => {
    const previous = undo.current.pop()
    if (!previous) return
    mask.current = previous
    setCanUndo(undo.current.length > 0)
    draw()
  }

  // On <body>, so no animated parent can trap it under the page's own bars.
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white animate-fade-in" role="dialog" aria-modal="true" aria-label={title}>
      <div className="pt-safe flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between px-4">
        <button type="button" onClick={onCancel} className="h-11 px-2 text-[15px] text-white/80 active:text-white" disabled={busy}>
          Cancel
        </button>
        <span className="text-[15px] font-semibold">{title}</span>
        <button
          type="button"
          onClick={stepBack}
          disabled={!canUndo || busy}
          aria-label="Undo"
          className="flex size-11 items-center justify-center text-white/80 active:text-white disabled:opacity-30"
        >
          <Undo2 className="size-5" strokeWidth={1.75} />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
        <div className="relative max-h-full" style={{ aspectRatio: `${width} / ${height}` }}>
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            aria-label={keep ? 'Photo: drag over the garment to bring parts back' : 'Photo: drag over the background to erase it'}
            className="block h-full max-h-[calc(100dvh-15rem)] w-auto max-w-full touch-none rounded-[var(--radius-photo)]"
            onPointerDown={onPointerDown}
            onPointerMove={paint}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => !last.current && setCursor(null)}
          />
          {cursor && (
            <span
              aria-hidden
              className={cn('pointer-events-none absolute rounded-full border-2', keep ? 'border-emerald-300' : 'border-white')}
              style={{ left: cursor.x - cursor.r, top: cursor.y - cursor.r, width: cursor.r * 2, height: cursor.r * 2 }}
            />
          )}
        </div>
      </div>

      <div className="pb-safe px-5 pt-4">
        <p className="mb-3 text-center text-[13px] text-white/60">
          {keep ? 'Paint over parts of the garment that went missing.' : 'Paint over bits of background to remove them.'}
        </p>
        <fieldset className="mx-auto mb-4 flex max-w-xs rounded-[10px] bg-white/15 p-[3px]">
          <legend className="sr-only">Brush</legend>
          {[
            { value: false, text: 'Erase' },
            { value: true, text: 'Restore' },
          ].map((opt) => (
            <label
              key={opt.text}
              className={cn(
                'flex h-8 flex-1 cursor-pointer items-center justify-center rounded-[8px] text-[13px] transition-colors duration-200',
                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white',
                keep === opt.value ? 'bg-white font-semibold text-black' : 'text-white/80',
              )}
            >
              <input type="radio" name="touch-up-brush" checked={keep === opt.value} onChange={() => setKeep(opt.value)} className="sr-only" />
              {opt.text}
            </label>
          ))}
        </fieldset>
        <label className="flex items-center gap-4 pb-4 text-sm text-white/70">
          Brush
          <input type="range" min={10} max={70} value={size} onChange={(e) => setSize(Number(e.target.value))} className="h-11 flex-1 accent-white" aria-label="Brush size" />
        </label>
        <Button
          fullWidth
          size="lg"
          loading={busy}
          className="mb-3 bg-white! text-black!"
          onClick={() => onDone({ data: mask.current, width, height })}
        >
          Done
        </Button>
      </div>
    </div>,
    document.body,
  )
}
