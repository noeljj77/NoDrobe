import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import { toast } from 'sonner'
import { processPhoto, type PixelCrop, type ProcessedPhoto } from '@/services/image/processPhoto'
import { cutoutFailureMessage, type CutoutFailure } from '@/services/image/cutout'
import type { CutoutMask } from '@/services/image/removeBackground'

/**
 * The photo chosen for one side of a piece: the plain (cropped) photo, the cut-out
 * made from it once ready, and which of the two the owner wants to keep.
 */
export interface PhotoChoice {
  plain: ProcessedPhoto
  cutout: ProcessedPhoto | null
  useCutout: boolean
  /** The garment's outline the cut-out was made from, for touching it up by hand. */
  outline?: CutoutMask | null
}

/** What gets uploaded: the cut-out (carrying the uncut original along) or the plain photo. */
export function chosenPhoto(choice: PhotoChoice | null): ProcessedPhoto | null {
  if (!choice) return null
  return choice.useCutout && choice.cutout ? { ...choice.cutout, original: choice.plain.full } : choice.plain
}

/** Drafts saved before background removal kept a bare photo; accept both. */
export function toPhotoChoice(saved: PhotoChoice | ProcessedPhoto): PhotoChoice {
  if ('plain' in saved) return { ...saved, useCutout: saved.useCutout && !!saved.cutout }
  return { plain: saved, cutout: null, useCutout: false }
}

export type CutoutStatus =
  | { state: 'idle' }
  | { state: 'working'; download: number | null }
  | { state: 'ready' }
  | { state: 'failed'; message: string }

const loadCutout = () => import('@/services/image/removeBackground')

/**
 * Pick → crop → process → (optionally) remove the background. Holds the chosen file
 * while cropping, then the photo choice and a local preview of what will be saved.
 * With `autoCutout`, the background is removed as soon as a photo is ready; the plain
 * photo shows meanwhile, and stays if removal fails.
 */
export function usePhotoStep({ autoCutout = false }: { autoCutout?: boolean } = {}) {
  const [file, setFile] = useState<File | null>(null)
  const [processing, setProcessing] = useState(false)
  const [choice, setChoice] = useState<PhotoChoice | null>(null)
  const [cutoutStatus, setCutoutStatus] = useState<CutoutStatus>({ state: 'idle' })
  const run = useRef<AbortController | null>(null)
  const photo = useMemo(() => chosenPhoto(choice), [choice])
  const previewUrl = useObjectUrl(photo?.full)

  /** Stop any cut-out being made, and hand its memory back. */
  const stop = useCallback(() => {
    run.current?.abort()
    run.current = null
  }, [])
  useEffect(() => stop, [stop])

  const startCutout = useCallback(async (plain: ProcessedPhoto, { asked = false } = {}) => {
    stop()
    const controller = new AbortController()
    const { signal } = controller
    run.current = controller
    setCutoutStatus({ state: 'working', download: null })
    try {
      const { cutOutPhoto } = await loadCutout()
      const { cutout, outline } = await cutOutPhoto(plain, {
        signal,
        asked,
        onDownload: (loaded, total) =>
          !signal.aborted && setCutoutStatus({ state: 'working', download: total ? loaded / total : null }),
      })
      if (signal.aborted) return
      setChoice((c) => (c && c.plain === plain ? { ...c, cutout, outline } : c))
      setCutoutStatus({ state: 'ready' })
    } catch (e) {
      if (signal.aborted) return
      const reason: CutoutFailure = e && typeof e === 'object' && 'reason' in e ? (e.reason as CutoutFailure) : 'unavailable'
      const message = cutoutFailureMessage(reason)
      setChoice((c) => (c && c.plain === plain ? { ...c, useCutout: false } : c))
      setCutoutStatus({ state: 'failed', message })
      toast(message)
    }
  }, [stop])

  /** A new plain photo replaces whatever was chosen; the cut-out follows if wanted. */
  const setPlain = useCallback(
    (plain: ProcessedPhoto, { cutout = autoCutout }: { cutout?: boolean } = {}) => {
      stop()
      setChoice({ plain, cutout: null, useCutout: cutout })
      setCutoutStatus({ state: 'idle' })
      if (cutout) void startCutout(plain)
    },
    [autoCutout, startCutout, stop],
  )

  const confirmCrop = useCallback(
    async (crop: PixelCrop, rotation: number) => {
      if (!file) return null
      setProcessing(true)
      try {
        const result = await processPhoto(file, crop, rotation)
        setPlain(result)
        setFile(null)
        return result
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "This photo couldn't be processed.")
        return null
      } finally {
        setProcessing(false)
      }
    },
    [file, setPlain],
  )

  /** Use an existing photo as it is (no cropping), e.g. a wishlist photo or a stored original. */
  const fromBlob = useCallback(
    async (blob: Blob, options?: { cutout?: boolean }) => {
      setProcessing(true)
      try {
        setPlain(await processPhoto(blob, null), options)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "This photo couldn't be processed.")
      } finally {
        setProcessing(false)
      }
    },
    [setPlain],
  )

  /** The before/after switch. Asking for the cut-out makes it if there isn't one yet. */
  const setUseCutout = useCallback(
    (use: boolean) => {
      if (!choice) return
      setChoice({ ...choice, useCutout: use })
      if (use && !choice.cutout && cutoutStatus.state !== 'working') void startCutout(choice.plain, { asked: true })
    },
    [choice, cutoutStatus.state, startCutout],
  )

  /** Save a hand-touched outline: the cut-out is composed again from it. */
  const retouch = useCallback(
    async (outline: CutoutMask) => {
      if (!choice) return false
      const plain = choice.plain
      try {
        const { composeCutout } = await loadCutout()
        const cutout = await composeCutout(plain, outline)
        setChoice((c) => (c && c.plain === plain ? { ...c, cutout, outline, useCutout: true } : c))
        return true
      } catch {
        toast("Nothing would be left of the photo. Keep a little more of the garment.")
        return false
      }
    },
    [choice],
  )

  const clear = useCallback(() => {
    stop()
    setChoice(null)
    setCutoutStatus({ state: 'idle' })
  }, [stop])

  /** Saving never waits for a cut-out: stop one that's still being made and keep the plain photo. */
  const settle = useCallback(() => {
    if (cutoutStatus.state === 'working') {
      stop()
      setChoice((c) => c && { ...c, useCutout: false })
      setCutoutStatus({ state: 'idle' })
    }
    return photo
  }, [cutoutStatus.state, photo, stop])

  /** Put back a photo kept in a draft. */
  const restore = useCallback(
    (saved: PhotoChoice | ProcessedPhoto) => {
      stop()
      const next = toPhotoChoice(saved)
      // The app was closed while the cut-out was being made: make it again.
      const redo = 'plain' in saved && saved.useCutout && !saved.cutout
      setChoice(redo ? { ...next, useCutout: true } : next)
      setCutoutStatus(next.cutout ? { state: 'ready' } : { state: 'idle' })
      if (redo) void startCutout(next.plain)
    },
    [startCutout, stop],
  )

  return {
    /** Props for <PhotoCropper> while a file is waiting to be cropped. */
    cropper: file
      ? {
          file,
          busy: processing,
          onCancel: () => setFile(null),
          onConfirm: (crop: PixelCrop, rotation: number) => void confirmCrop(crop, rotation),
        }
      : null,
    fromBlob,
    /** File waiting to be cropped (show the cropper while set). */
    file,
    pick: setFile,
    cancelCrop: () => setFile(null),
    confirmCrop,
    processing,
    /** The photo that will be saved (cut-out or plain). */
    photo,
    /** Everything chosen, for drafts. */
    choice,
    previewUrl,
    cutoutStatus,
    setUseCutout,
    retouch,
    settle,
    clear,
    restore,
  }
}

export type PhotoStep = ReturnType<typeof usePhotoStep>
