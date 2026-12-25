import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RotateCcw, RotateCw } from 'lucide-react'
import { Button } from '@/components/common'
import { CUTOUT_BACKING } from '@/services/image/cutout'
import { rotatedSize } from '@/services/image/rotate'
import { useModalFocus } from '@/hooks/useModalFocus'
import { cn } from '@/utils/cn'

interface CutoutRotateProps {
  /** The finished cut-out as it is now. */
  src: string
  /** Its size, for its shape on screen. */
  width: number
  height: number
  /** How far it's already turned, in degrees. */
  turn: number
  title?: string
  busy?: boolean
  onCancel: () => void
  onDone: (turn: number) => void
}

const STRAIGHTEN = 45
/** "−2.5°", "0°", "12°" */
const degrees = (d: number) => `${d < 0 ? '−' : ''}${Math.abs(Math.round(d * 10) / 10)}°`
/** Into −180…180. */
const normal = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

/**
 * Turn a finished cut-out (touch-ups and all) until it sits straight. Only the garment turns:
 * it stays on its plain backing, so there are never empty corners.
 */
export function CutoutRotate({ src, width, height, turn, title = 'Rotate', busy, onCancel, onDone }: CutoutRotateProps) {
  const box = useModalFocus(onCancel, busy)
  const [quarter, setQuarter] = useState(() => Math.round(turn / 90) * 90)
  const [tilt, setTilt] = useState(() => turn - Math.round(turn / 90) * 90)
  const total = normal(quarter + tilt)
  const change = total - turn
  const areaRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ w: number; h: number } | null>(null)

  // Sized by measuring, as the touch-up is (CSS sizing alone can come out at nothing on iPhone).
  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area) return
    const measure = () => {
      const k = Math.min((area.clientWidth - 32) / width, (area.clientHeight - 16) / height)
      if (k > 0) setFit((was) => (was && Math.abs(was.w - width * k) < 0.5 ? was : { w: Math.floor(width * k), h: Math.floor(height * k) }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(area)
    return () => watch.disconnect()
  }, [width, height])

  // The preview turns the whole picture (its backing matches the frame's) and shrinks it to stay inside.
  const turned = rotatedSize(width, height, change)
  const shrink = Math.min(1, width / turned.width, height / turned.height)

  return createPortal(
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none animate-fade-in" role="dialog" aria-modal="true" aria-label={title}>
      <div className="pt-safe flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between px-4">
        <button type="button" onClick={onCancel} className="h-11 px-2 text-[15px] text-white/80 active:text-white" disabled={busy}>
          Cancel
        </button>
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="w-16" aria-hidden />
      </div>

      <div ref={areaRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 py-2">
        <div
          className="relative shrink-0 overflow-hidden rounded-[var(--radius-photo)]"
          style={{ width: fit?.w ?? 0, height: fit?.h ?? 0, backgroundColor: CUTOUT_BACKING }}
        >
          <img
            src={src}
            alt=""
            className="size-full transition-transform duration-150 ease-out"
            style={{ transform: `rotate(${change}deg) scale(${shrink})` }}
            data-testid="rotate-preview"
            data-turn={total}
          />
          {/* A level guide */}
          <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="border-[0.5px] border-black/15" />
            ))}
          </div>
        </div>
      </div>

      <div className="pb-safe px-5 pt-4">
        <div className="mb-1 flex justify-center">
          <button
            type="button"
            onClick={() => {
              setQuarter(0)
              setTilt(0)
            }}
            disabled={total === 0}
            aria-label="Turn: back to how it was made"
            className={cn('h-9 px-3 text-[15px] tabular-nums', total === 0 ? 'text-white/50' : 'font-semibold text-white active:opacity-60')}
          >
            {degrees(total)}
          </button>
        </div>
        <div className="flex items-center gap-3 pb-4">
          <button
            type="button"
            onClick={() => setQuarter((q) => q - 90)}
            aria-label="Turn left 90 degrees"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 active:bg-white/25"
          >
            <RotateCcw className="size-5" strokeWidth={1.5} />
          </button>
          <input
            type="range"
            min={-STRAIGHTEN}
            max={STRAIGHTEN}
            step={0.5}
            value={tilt}
            onChange={(e) => setTilt(Number(e.target.value))}
            className="slider min-w-0 flex-1"
            aria-label="Turn"
            aria-valuetext={degrees(tilt)}
          />
          <button
            type="button"
            onClick={() => setQuarter((q) => q + 90)}
            aria-label="Turn right 90 degrees"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 active:bg-white/25"
          >
            <RotateCw className="size-5" strokeWidth={1.5} />
          </button>
        </div>
        <p className="mb-3 text-center text-[13px] text-white/60">Line the piece up with the guide. Your touch-ups are kept.</p>
        <Button fullWidth size="lg" loading={busy} className="mb-3 bg-white! text-black!" onClick={() => onDone(total)}>
          Done
        </Button>
      </div>
    </div>,
    document.body,
  )
}
