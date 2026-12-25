import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Cropper, { type Area, type MediaSize } from 'react-easy-crop'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/common'
import { useModalFocus } from '@/hooks/useModalFocus'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import type { PixelCrop } from '@/services/image/processPhoto'
import { coverZoom, frameSize } from '@/services/image/rotate'
import { cn } from '@/utils/cn'

export const PHOTO_ASPECT = 4 / 5
/** How far the Straighten slider turns the photo either way, in degrees. */
export const MAX_STRAIGHTEN = 45
const MAX_ZOOM = 3

interface PhotoCropperProps {
  file: File
  onCancel: () => void
  onConfirm: (crop: PixelCrop, rotation: number) => void
  busy?: boolean
  /** Heading, e.g. "Frame the back". */
  title?: string
}

/** "−2.5°", "0°", "12°" */
const degrees = (d: number) => `${d < 0 ? '−' : ''}${Math.abs(d)}°`

/**
 * Full-screen crop step: drag to frame the garment, pinch or slide to zoom, turn in 90° steps,
 * and straighten by any angle. Straightening zooms in just enough that the frame shows no
 * empty corner, as in Photos; zoom back out to keep more of the photo, and the corners are white.
 */
export function PhotoCropper({ file, onCancel, onConfirm, busy, title = 'Frame the piece' }: PhotoCropperProps) {
  const src = useObjectUrl(file)
  const box = useModalFocus(onCancel, busy)
  /** The photo that couldn't be shown, if any: damaged, or a kind this browser can't open. */
  const [broken, setBroken] = useState<string | null>(null)
  const unreadable = !!src && broken === src
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [quarter, setQuarter] = useState(0)
  const [tilt, setTilt] = useState(0)
  const [pixels, setPixels] = useState<Area | null>(null)
  const [media, setMedia] = useState<{ width: number; height: number } | null>(null)
  const [area, setArea] = useState<{ width: number; height: number } | null>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const rotation = quarter + tilt

  // The frame keeps its size while straightening (it would shrink and grow with every degree otherwise).
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const measure = () => setArea((was) => (was && was.width === el.clientWidth && was.height === el.clientHeight ? was : { width: el.clientWidth, height: el.clientHeight }))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const frame = media && area ? frameSize(media, area, PHOTO_ASPECT, quarter / 90) : undefined

  const straighten = (value: number) => {
    setTilt(value)
    if (media && frame) setZoom((z) => Math.max(z, coverZoom(media, frame, quarter + value)))
  }

  // On <body>: inside the page's animated area it would stretch to the whole form and sit under its bars.
  return createPortal(
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="pt-safe flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between px-4">
        <button type="button" onClick={onCancel} className="h-11 px-2 text-[15px] text-white/80 active:text-white" disabled={busy}>
          Cancel
        </button>
        <span className="text-[15px] font-medium">{title}</span>
        <button
          type="button"
          onClick={() => setQuarter((r) => (r + 90) % 360)}
          aria-label="Rotate 90 degrees"
          className="flex size-11 items-center justify-center text-white/80 active:text-white"
          disabled={busy}
        >
          <RotateCw className="size-5" strokeWidth={1.5} />
        </button>
      </div>

      <div ref={areaRef} className="relative flex-1">
        {unreadable && (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 px-10 text-center">
            <p className="text-[17px] font-semibold">This photo can't be opened</p>
            <p className="text-[15px] text-white/70">The file may be damaged. Cancel and choose another one.</p>
          </div>
        )}
        {src && !unreadable && (
          <Cropper
            image={src}
            mediaProps={{ onError: () => setBroken(src) }}
            crop={crop}
            zoom={zoom}
            maxZoom={MAX_ZOOM}
            rotation={rotation}
            aspect={PHOTO_ASPECT}
            cropSize={frame}
            setMediaSize={(m: MediaSize) => setMedia((was) => (was && was.width === m.width && was.height === m.height ? was : { width: m.width, height: m.height }))}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, areaPixels) => setPixels(areaPixels)}
            showGrid={tilt !== 0}
            // Corners the turned photo doesn't reach are saved white: show them white
            style={{
              containerStyle: tilt !== 0 ? { backgroundColor: '#ffffff' } : undefined,
              cropAreaStyle: { border: '1px solid rgba(255,255,255,0.7)', borderRadius: 14 },
            }}
            objectFit="contain"
          />
        )}
      </div>

      <div className="pb-safe px-5 pt-4">
        <div className="flex items-center gap-4 pb-1 text-sm text-white/70">
          <label htmlFor="straighten" className="w-[5.5rem] shrink-0">
            Straighten
          </label>
          <input
            id="straighten"
            type="range"
            min={-MAX_STRAIGHTEN}
            max={MAX_STRAIGHTEN}
            step={0.5}
            value={tilt}
            onChange={(e) => straighten(Number(e.target.value))}
            className="slider min-w-0 flex-1"
            aria-label="Straighten"
            aria-valuetext={degrees(tilt)}
          />
          <button
            type="button"
            onClick={() => straighten(0)}
            disabled={tilt === 0}
            aria-label="Straighten: back to level"
            className={cn('h-11 w-12 shrink-0 text-right tabular-nums', tilt === 0 ? 'text-white/50' : 'font-semibold text-white active:opacity-60')}
          >
            {degrees(tilt)}
          </button>
        </div>
        <label className="flex items-center gap-4 pb-4 text-sm text-white/70">
          <span className="w-[5.5rem] shrink-0">Zoom</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="slider min-w-0 flex-1"
            aria-label="Zoom"
          />
          <span className="w-12 shrink-0" aria-hidden />
        </label>
        <Button
          fullWidth
          size="lg"
          className="mb-3 bg-white! text-black!"
          loading={busy}
          disabled={!pixels}
          onClick={() => pixels && onConfirm(pixels, rotation)}
        >
          {busy ? 'Preparing photo…' : 'Use photo'}
        </Button>
      </div>
    </div>,
    document.body,
  )
}
