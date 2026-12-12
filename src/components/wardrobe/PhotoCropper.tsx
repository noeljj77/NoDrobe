import { useState } from 'react'
import { createPortal } from 'react-dom'
import Cropper, { type Area } from 'react-easy-crop'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/common'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import type { PixelCrop } from '@/services/image/processPhoto'

export const PHOTO_ASPECT = 4 / 5

interface PhotoCropperProps {
  file: File
  onCancel: () => void
  onConfirm: (crop: PixelCrop, rotation: number) => void
  busy?: boolean
  /** Heading, e.g. "Frame the back". */
  title?: string
}

/** Full-screen crop step: drag to frame the garment, pinch or slide to zoom, rotate in 90° steps. */
export function PhotoCropper({ file, onCancel, onConfirm, busy, title = 'Frame the piece' }: PhotoCropperProps) {
  const src = useObjectUrl(file)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [pixels, setPixels] = useState<Area | null>(null)

  // On <body>: inside the page's animated area it would stretch to the whole form and sit under its bars.
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="pt-safe flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between px-4">
        <button type="button" onClick={onCancel} className="h-11 px-2 text-[15px] text-white/80 active:text-white" disabled={busy}>
          Cancel
        </button>
        <span className="text-[15px] font-medium">{title}</span>
        <button
          type="button"
          onClick={() => setRotation((r) => (r + 90) % 360)}
          aria-label="Rotate 90 degrees"
          className="flex size-11 items-center justify-center text-white/80 active:text-white"
          disabled={busy}
        >
          <RotateCw className="size-5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="relative flex-1">
        {src && (
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            rotation={rotation}
            aspect={PHOTO_ASPECT}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, areaPixels) => setPixels(areaPixels)}
            showGrid={false}
            objectFit="contain"
            style={{ cropAreaStyle: { border: '1px solid rgba(255,255,255,0.7)', borderRadius: 14 } }}
          />
        )}
      </div>

      <div className="pb-safe px-5 pt-4">
        <label className="flex items-center gap-4 pb-4 text-sm text-white/70">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-11 flex-1 accent-white"
            aria-label="Zoom"
          />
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
