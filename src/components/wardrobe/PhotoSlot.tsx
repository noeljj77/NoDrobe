import { useId, useState } from 'react'
import { Plus, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import type { PhotoStep } from '@/features/clothing/usePhotoStep'
import { getSignedUrl } from '@/services/storage/signedUrls'
import { cn } from '@/utils/cn'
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
  const [loadingStored, setLoadingStored] = useState(false)
  const status = step.cutoutStatus
  const hasNew = !!step.choice
  const hasStored = !hasNew && !removed && !!stored?.full
  const isEmpty = !hasNew && !hasStored
  const label = side === 'front' ? 'Front' : 'Back'

  // Which way the switch points: the new photo's choice, or whether the saved one is a cut-out.
  const cutOut = hasNew ? step.choice!.useCutout : hasStored ? !!stored?.original : false
  const working = status.state === 'working' || loadingStored || step.processing

  const choose = async (wantCutout: boolean) => {
    if (hasNew) return step.setUseCutout(wantCutout)
    if (!stored?.full || wantCutout === cutOut) return
    // Switching a saved photo: start again from its original (or from the photo itself).
    setLoadingStored(true)
    try {
      const blob = await fetchPhoto(wantCutout ? stored.full : (stored.original ?? stored.full))
      await step.fromBlob(blob, { cutout: wantCutout })
    } catch {
      toast.error("Couldn't load the saved photo. Check your connection and try again.")
    } finally {
      setLoadingStored(false)
    }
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
          <div
            className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1.5 rounded-[var(--radius-photo)] border border-dashed border-line bg-surface text-center text-[13px] text-muted"
            aria-hidden
          >
            <Plus className="size-5" strokeWidth={1.25} />
            {side === 'back' ? 'Back photo' : 'No photo'}
          </div>
        )}

        {working && (
          <span
            className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 truncate whitespace-nowrap rounded-full bg-surface/90 px-2 py-1.5 text-[12px] text-text shadow-float backdrop-blur animate-pop"
            role="status"
          >
            <Sparkles className="size-3.5 animate-pulse" strokeWidth={1.5} aria-hidden />
            {status.state === 'working' && status.download !== null && status.download < 1
              ? `Getting ready… ${Math.round(status.download * 100)}%`
              : 'Cutting out…'}
          </span>
        )}

        {(hasNew || hasStored) && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${label.toLowerCase()} photo`}
            className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-surface/90 text-text backdrop-blur active:bg-well"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {(hasNew || hasStored) && (
        <fieldset className="mt-2 flex rounded-full bg-well p-0.5" disabled={working && !hasNew}>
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
                  'relative flex h-8 flex-1 cursor-pointer items-center justify-center rounded-full text-[13px] transition-colors',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink',
                  checked ? 'bg-surface font-medium text-text shadow-[0_1px_3px_rgb(0_0_0/0.08)]' : 'text-muted',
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
      {status.state === 'failed' && hasNew && !step.choice!.useCutout && (
        <p className="mt-1.5 text-[12px] leading-snug text-muted">{status.message}</p>
      )}

      <div className="mt-2">
        {removed && onUndoRemove ? (
          <button type="button" className="h-9 text-sm text-muted underline" onClick={onUndoRemove}>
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
    </div>
  )
}
