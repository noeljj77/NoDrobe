import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/common'
import { paintStroke } from '@/services/image/maskTools'
import type { CutoutMask } from '@/services/image/removeBackground'
import type { ProcessedPhoto } from '@/services/image/processPhoto'
import { useModalFocus } from '@/hooks/useModalFocus'
import { cn } from '@/utils/cn'
import { reportProblem } from '@/services/problems/report'

interface CutoutTouchUpProps {
  plain: ProcessedPhoto
  outline: CutoutMask
  title?: string
  busy?: boolean
  onCancel: () => void
  onDone: (outline: CutoutMask) => void
}

const MAX_UNDO = 20
const MAX_ZOOM = 6
const NO_ZOOM = { k: 1, x: 0, y: 0 }
/** Removed parts show as a faint ghost on a light checkerboard: clear against any garment, black ones included. */
const GHOST = 0.22

interface Point {
  x: number
  y: number
}

/**
 * Touch up a cut-out by hand: paint with a finger to erase bits of background the model kept,
 * or to restore parts of the garment it dropped; two fingers zoom in and move around. Works on the outline at the model's size; the
 * cut-out is composed again from it afterwards.
 */
export function CutoutTouchUp({ plain, outline, title = 'Touch up', busy, onCancel, onDone }: CutoutTouchUpProps) {
  const box = useModalFocus(onCancel, busy)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const photo = useRef<ImageData | null>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const [copy] = useState(() => new Uint8Array(outline.data)) // once, not on every render
  const mask = useRef<Uint8Array>(copy)
  const view = useRef<ImageData | null>(null)
  const undo = useRef<Uint8Array[]>([])
  const last = useRef<Point | null>(null)
  const fingers = useRef(new Map<number, Point>())
  const pinch = useRef<(Point & { distance: number; zoom: typeof NO_ZOOM; left: number; top: number; w: number; h: number }) | null>(null)
  const [zoom, setZoom] = useState(NO_ZOOM)
  const [ready, setReady] = useState(false)
  const [keep, setKeep] = useState(false)
  const [size, setSize] = useState(28)
  const [canUndo, setCanUndo] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number; r: number } | null>(null)
  /** While the brush slider moves (and a moment after), the brush shows on the photo at its real size. */
  const [sizing, setSizing] = useState(false)
  const sizingDone = useRef<ReturnType<typeof setTimeout>>(undefined)
  const showBrush = (hideAfter: number | null) => {
    clearTimeout(sizingDone.current)
    setSizing(true)
    if (hideAfter !== null) sizingDone.current = setTimeout(() => setSizing(false), hideAfter)
  }
  useEffect(() => () => clearTimeout(sizingDone.current), [])
  const { width, height } = outline
  /** The photo's size on screen, measured: as large as fits, never left to CSS (iPhone Safari drew it at no size). */
  const [fit, setFit] = useState<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area) return
    const measure = () => {
      const style = getComputedStyle(area)
      const room = {
        w: area.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        h: area.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
      }
      const k = Math.min(room.w / width, room.h / height)
      if (k > 0) setFit((was) => (was && Math.abs(was.w - width * k) < 0.5 ? was : { w: Math.floor(width * k), h: Math.floor(height * k) }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(area)
    return () => watch.disconnect()
  }, [width, height])

  /** Redraw part of the view: garment as it is, removed parts on a checkerboard. */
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
          const k = a + (1 - a) * GHOST
          const board = (((xx >> 5) + (yy >> 5)) & 1 ? 212 : 238) * (1 - k)
          out.data[i * 4] = src.data[i * 4]! * k + board
          out.data[i * 4 + 1] = src.data[i * 4 + 1]! * k + board
          out.data[i * 4 + 2] = src.data[i * 4 + 2]! * k + board
          out.data[i * 4 + 3] = 255
        }
      }
      ctx.putImageData(out, 0, 0, x, y, w, h)
    },
    [width, height],
  )

  const cancel = useRef(onCancel)
  useEffect(() => {
    cancel.current = onCancel
  })
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const { photoPixels } = await import('@/services/image/removeBackground')
      const pixels = await photoPixels(plain.full)
      if (cancelled) return
      // The photo is resized the same way the model saw it, so sizes match the outline.
      // A canvas the phone has no memory left for draws nothing: say so rather than show black.
      const canvas = canvasRef.current
      if (!canvas) return
      canvas.width = width // in case an earlier close handed its memory back
      canvas.height = height
      if (!canvas.getContext('2d')) throw new Error('No canvas')
      photo.current = pixels
      view.current = new ImageData(width, height)
      draw()
      setReady(true)
    }
    load().catch((e: unknown) => {
      if (cancelled) return
      reportProblem('touch-up: photo would not open', e, { width, height })
      toast.error("This photo couldn't be opened. Close and reopen the app, then try again.")
      cancel.current()
    })
    const canvas = canvasRef.current
    return () => {
      cancelled = true
      // Hand its memory back now rather than whenever the browser gets round to it.
      if (canvas) canvas.width = canvas.height = 0
    }
  }, [plain.full, width, height, draw])

  /** Where the finger is on the outline. The brush is sized on screen, so zooming in makes it finer. */
  const toMask = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    const scale = width / rect.width
    return { x: (e.clientX - rect.left) * scale, y: (e.clientY - rect.top) * scale, radius: (size / 2) * scale }
  }

  const paint = (e: React.PointerEvent) => {
    const p = toMask(e)
    const area = areaRef.current!.getBoundingClientRect()
    setCursor({ x: e.clientX - area.left, y: e.clientY - area.top, r: size / 2 })
    if (!last.current) return
    const box = paintStroke(mask.current, width, height, last.current, p, p.radius, keep)
    last.current = { x: p.x, y: p.y }
    if (box.w > 0 && box.h > 0) draw(box.x, box.y, box.w, box.h)
  }

  /** The two fingers' distance and midpoint, relative to where the photo sits unzoomed. */
  const twoFingers = () => {
    const [a, b] = [...fingers.current.values()] as [Point, Point]
    return { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ready) return
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size === 2) {
      // A second finger means zooming: take back the dab the first one made.
      if (last.current) stepBack()
      last.current = null
      setCursor(null)
      const rect = canvasRef.current!.getBoundingClientRect()
      pinch.current = { ...twoFingers(), zoom, left: rect.left - zoom.x, top: rect.top - zoom.y, w: rect.width / zoom.k, h: rect.height / zoom.k }
    }
    if (fingers.current.size > 1 || pinch.current) return
    undo.current = [...undo.current.slice(-(MAX_UNDO - 1)), new Uint8Array(mask.current)]
    setCanUndo(true)
    const p = toMask(e)
    last.current = { x: p.x, y: p.y }
    paint(e)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const start = pinch.current
    if (!start) return paint(e)
    if (fingers.current.size < 2) return
    const now = twoFingers()
    const k = Math.min(MAX_ZOOM, Math.max(1, (start.zoom.k * now.distance) / start.distance))
    // Keep the spot between the fingers under them, and the photo's edges outside its frame.
    const x = now.x - start.left - ((start.x - start.left - start.zoom.x) / start.zoom.k) * k
    const y = now.y - start.top - ((start.y - start.top - start.zoom.y) / start.zoom.k) * k
    setZoom({ k, x: Math.min(0, Math.max(start.w * (1 - k), x)), y: Math.min(0, Math.max(start.h * (1 - k), y)) })
  }

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId)
    if (fingers.current.size === 0) pinch.current = null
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
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none animate-fade-in" role="dialog" aria-modal="true" aria-label={title}>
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

      <div
        ref={areaRef}
        className="relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden px-4 py-2 select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => !last.current && setCursor(null)}
      >
        <div
          className="relative shrink-0 origin-top-left"
          style={{ width: fit?.w ?? 0, height: fit?.h ?? 0, transform: zoom.k > 1 ? `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.k})` : undefined }}
        >
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            aria-label={keep ? 'Photo: drag over the garment to bring parts back' : 'Photo: drag over the background to erase it'}
            className="block size-full rounded-[var(--radius-photo)]"
          />
        </div>
        <span
          aria-hidden
          data-testid="brush-preview"
          data-showing={sizing && !cursor ? '' : undefined}
          className={cn(
            'pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 rounded-full border-2 border-white bg-white/25 shadow-[0_0_0_1.5px_rgb(0_0_0/0.7)] transition-opacity duration-200',
            sizing && !cursor ? 'opacity-100' : 'opacity-0',
          )}
          style={{ width: size, height: size }}
        />
        {cursor && (
          <span
            aria-hidden
            className="pointer-events-none absolute rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgb(0_0_0/0.7)]"
            style={{ left: cursor.x - cursor.r, top: cursor.y - cursor.r, width: cursor.r * 2, height: cursor.r * 2 }}
          />
        )}
      </div>

      <div className="pb-safe relative px-5 pt-4">
        {zoom.k > 1 && (
          <button
            type="button"
            onClick={() => setZoom(NO_ZOOM)}
            className="absolute right-4 bottom-full mb-3 h-9 rounded-full bg-black/70 px-4 text-[13px] text-white backdrop-blur active:bg-black"
          >
            Whole photo
          </button>
        )}
        <p className="mb-3 text-center text-[13px] text-white/60">
          {keep ? 'Paint over missing parts to bring them back.' : 'Paint over anything to remove it.'} Pinch to zoom in.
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
          <input
            type="range"
            min={10}
            max={70}
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value))
              showBrush(900)
            }}
            onPointerDown={() => showBrush(null)}
            onPointerUp={() => showBrush(600)}
            onPointerCancel={() => showBrush(600)}
            className="slider flex-1"
            aria-label="Brush size"
          />
        </label>
        <Button
          fullWidth
          size="lg"
          loading={busy}
          disabled={!ready}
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
