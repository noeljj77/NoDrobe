import { useId, useRef, useState } from 'react'
import { Brush, Crop, Plus, RotateCw, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import type { PhotoStep } from '@/features/clothing/usePhotoStep'
import { getSignedUrl } from '@/services/storage/signedUrls'
import { cn } from '@/utils/cn'
import { CutoutRotate } from './CutoutRotate'
import { CutoutTouchUp } from './CutoutTouchUp'
import { ItemPhoto } from './ItemPhoto'
import { PhotoPicker } from './PhotoPicker'

/** A photo already saved for this side (when editing). */
export interface StoredPhoto {
  full: string | null
  thumb: string | null
  /** Set when the saved photo is a cut-out: the uncut original. */
  original: string | null
}

interface PhotoSlotProps {
  side: 'front' | 'back'
  step: PhotoStep
  /** The piece's name, for the photo's description. */
  name?: string
  stored?: StoredPhoto | null
  /** The saved photo is marked for removal. */
  removed?: boolean
  /** Allow taking the photo away (the back photo; the front only when editing). */
  onRemove?: () => void
  onUndoRemove?: () => void
  /** A new file was picked (to show the cropper). */
  onPick: (file: File) => void
}

async function fetchPhoto(path: string): Promise<Blob> {
  const response = await fetch(await getSignedUrl(path))
  if (!response.ok) throw new Error()
  return response.blob()
}

/**
 * One side of a piece's photos: preview on the oat backing, the
 * *Cut out | Original* switch, and replace/remove actions.
 */
export function PhotoSlot({ side, step, name = '', stored, removed, onRemove, onUndoRemove, onPick }: PhotoSlotProps) {
  const switchName = useId()
  const picker = useRef<HTMLDivElement>(null)
  const [loadingStored, setLoadingStored] = useState(false)
  const [touchingUp, setTouchingUp] = useState(false)
  const [savingTouchUp, setSavingTouchUp] = useState(false)
  const [rotating, setRotating] = useState(false)
  /** The photo being touched up was opened from the saved one: cancelling goes back to it. */
  const [openedSaved, setOpenedSaved] = useState(false)
  const status = step.cutoutStatus
  const hasNew = !!step.choice
  const hasStored = !hasNew && !removed && !!stored?.full
  const isEmpty = !hasNew && !hasStored
  const label = side === 'front' ? 'Front' : 'Back'

  // Which way the switch points: the new photo's choice, or whether the saved one is a cut-out.
  const cutOut = hasNew ? step.choice!.useCutout : hasStored ? !!stored?.original : false
  const working = status.state === 'working' || loadingStored || step.processing
  const choice = step.choice
  // A saved cut-out can be touched up too.
  const canTouchUp = !working && (hasNew ? !!choice?.useCutout && !!choice.cutout && !!choice.outline : hasStored && cutOut)

  /** Work on the saved photo: start from its original (or from the photo itself if it was never cut out). */
  const openSaved = async (wantCutout: boolean) => {
    if (!stored?.full) return false
    setLoadingStored(true)
    try {
      const file = await fetchPhoto(stored.original ?? stored.full)
      return await step.openSaved(file, { cutout: wantCutout })
    } catch {
      toast.error("Couldn't load the saved photo. Check your connection and try again.")
      return false
    } finally {
      setLoadingStored(false)
    }
  }

  const choose = async (wantCutout: boolean) => {
    if (hasNew) return step.setUseCutout(wantCutout)
    if (wantCutout !== cutOut) await openSaved(wantCutout)
  }

  /** Crop and turn the photo again: a new one from the whole photo it came from, a saved one from itself. */
  const reframe = async () => {
    if (hasNew) return step.reframe(null, !!choice?.useCutout)
    if (!stored?.full) return
    setLoadingStored(true)
    try {
      const { splitOutline } = await import('@/services/image/outlineFile')
      const { photo } = await splitOutline(await fetchPhoto(stored.original ?? stored.full))
      step.reframe(photo, cutOut)
    } catch {
      toast.error("Couldn't load the saved photo. Check your connection and try again.")
    } finally {
      setLoadingStored(false)
    }
  }

  const touchUp = async () => {
    if (!hasNew && !(await openSaved(true))) return
    setOpenedSaved(!hasNew)
    setTouchingUp(true)
  }

  const rotate = async () => {
    if (!hasNew && !(await openSaved(true))) return
    setOpenedSaved(!hasNew)
    setRotating(true)
  }

  return (
    <div className="min-w-0">
      <p className="mb-2 text-[13px] text-muted">
        {label}
        {side === 'back' && <span> · optional</span>}
      </p>

      <div className="relative">
        {step.previewUrl ? (
          <img
            src={step.previewUrl}
            alt={`${label} photo of ${name || 'this piece'}`}
            className="aspect-[4/5] w-full rounded-[var(--radius-photo)] bg-well object-cover"
          />
        ) : hasStored ? (
          <ItemPhoto path={stored!.thumb ?? stored!.full} alt={`${label} photo of ${name || 'this piece'}`} className="aspect-[4/5] w-full rounded-[var(--radius-photo)]" />
        ) : (
          <button
            type="button"
            onClick={() => picker.current?.querySelector<HTMLInputElement>('input:not([capture])')?.click()}
            aria-label={`Add a ${label.toLowerCase()} photo`}
            className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1.5 rounded-[var(--radius-photo)] bg-field text-center text-[15px] text-tint active:opacity-60"
          >
            <Plus className="size-6" strokeWidth={1.75} aria-hidden />
            {side === 'back' ? 'Back photo' : 'Add photo'}
          </button>
        )}

        {working && (
          <span
            className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 truncate whitespace-nowrap rounded-full bg-surface/90 px-2 py-1.5 text-[12px] text-text shadow-float backdrop-blur animate-pop"
            role="status"
          >
            <Sparkles className="size-3.5 animate-pulse" strokeWidth={1.5} aria-hidden />
            {status.state === 'working' && status.download !== null && status.download < 1
              ? `Getting ready… ${Math.round(status.download * 100)}%`
              : loadingStored && status.state !== 'working'
                ? 'Opening…'
                : 'Cutting out…'}
          </span>
        )}

        {(hasNew || hasStored) && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${label.toLowerCase()} photo`}
            className="absolute top-1 right-1 flex size-9 items-center justify-center rounded-full bg-surface/90 text-text backdrop-blur active:bg-well"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      <div className="mt-2" ref={picker}>
        {removed && onUndoRemove ? (
          <button type="button" className="h-10 text-[15px] text-tint active:opacity-50" onClick={onUndoRemove}>
            Keep {label.toLowerCase()} photo
          </button>
        ) : (
          <PhotoPicker
            variant="icons"
            onPick={onPick}
            labelPrefix={isEmpty ? `Add ${label.toLowerCase()} photo` : `Replace ${label.toLowerCase()} photo`}
            testId={side === 'back' ? 'back-photo-library-input' : undefined}
          />
        )}
      </div>

      {(hasNew || hasStored) && (
        <fieldset className="mt-2 flex rounded-full bg-fill p-[3px]" disabled={working && !hasNew}>
          <legend className="sr-only">{label} photo background</legend>
          {[
            { value: true, text: 'Cut out' },
            { value: false, text: 'Original' },
          ].map((opt) => {
            const checked = opt.value === cutOut
            return (
              <label
                key={opt.text}
                className={cn(
                  'relative flex h-8 flex-1 cursor-pointer items-center justify-center rounded-full text-[13px] transition-[background-color,color,box-shadow] duration-200',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink',
                  checked ? 'bg-surface font-semibold text-text shadow-[0_3px_8px_rgb(0_0_0/0.12)] dark:bg-[#636366]' : 'text-text/80',
                )}
              >
                <input
                  type="radio"
                  name={switchName}
                  checked={checked}
                  onChange={() => void choose(opt.value)}
                  className="sr-only"
                />
                {opt.text}
              </label>
            )
          })}
        </fieldset>
      )}
      {canTouchUp && (
        <button
          type="button"
          onClick={() => void rotate()}
          className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-fill text-[14px] font-medium text-tint transition-opacity active:opacity-60"
        >
          <RotateCw className="size-4" strokeWidth={1.75} aria-hidden />
          Rotate
          <span className="sr-only">{label.toLowerCase()} cut-out</span>
        </button>
      )}
      {(hasNew || hasStored) && !working && !cutOut && (
        <button
          type="button"
          onClick={() => void reframe()}
          className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-fill text-[14px] font-medium text-tint transition-opacity active:opacity-60"
        >
          <Crop className="size-4" strokeWidth={1.75} aria-hidden />
          Crop & rotate
          <span className="sr-only">{label.toLowerCase()}</span>
        </button>
      )}
      {canTouchUp && (
        <button
          type="button"
          onClick={() => void touchUp()}
          className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-fill text-[14px] font-medium text-tint transition-opacity active:opacity-60"
        >
          <Brush className="size-4" strokeWidth={1.75} aria-hidden />
          Touch up
          <span className="sr-only">{label.toLowerCase()}</span>
        </button>
      )}
      {rotating && choice?.outline && choice.cutout && step.previewUrl && (
        <CutoutRotate
          src={step.previewUrl}
          width={choice.cutout.width}
          height={choice.cutout.height}
          turn={choice.outline.turn ?? 0}
          title={`Rotate the ${label.toLowerCase()}`}
          busy={savingTouchUp}
          onCancel={() => {
            setRotating(false)
            if (openedSaved) step.clear()
          }}
          onDone={async (turn) => {
            setSavingTouchUp(true)
            const done = await step.turn(turn)
            setSavingTouchUp(false)
            if (done) setRotating(false)
          }}
        />
      )}
      {touchingUp && choice?.outline && (
        <CutoutTouchUp
          plain={choice.plain}
          outline={choice.outline}
          title={`Touch up the ${label.toLowerCase()}`}
          busy={savingTouchUp}
          onCancel={() => {
            setTouchingUp(false)
            if (openedSaved) step.clear()
          }}
          onDone={async (outline) => {
            setSavingTouchUp(true)
            const saved = await step.retouch(outline)
            setSavingTouchUp(false)
            if (saved) setTouchingUp(false)
          }}
        />
      )}
      {status.state === 'working' && <p className="mt-1.5 text-[12px] leading-snug text-muted">No need to wait. {stored?.full ? 'Save now and the saved photo stays as it is.' : 'Save now and the original photo is kept.'}</p>}
      {status.state === 'failed' && hasNew && !step.choice!.useCutout && (
        <p className="mt-1.5 text-[12px] leading-snug text-muted">{status.message}</p>
      )}
    </div>
  )
}
