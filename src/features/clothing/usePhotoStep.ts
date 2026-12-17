import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import { toast } from 'sonner'
import { processPhoto, type PixelCrop, type ProcessedPhoto } from '@/services/image/processPhoto'
import { cutoutFailureMessage, type CutoutFailure } from '@/services/image/cutout'
import type { CutoutMask } from '@/services/image/removeBackground'
import { reportProblem } from '@/services/problems/report'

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
  return choice.useCutout && choice.cutout ? { ...choice.cutout, original: choice.cutout.original ?? choice.plain.full } : choice.plain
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
  /** The choice was opened from a photo that's already saved: until it's ready, the saved one stands. */
  const fromSaved = useRef(false)
  /** The whole photo the chosen one was cropped from, so it can be framed again from scratch. */
  const picked = useRef<Blob | null>(null)
  /** Reframing an existing photo keeps its cut-out choice; a newly picked one follows `autoCutout`. */
  const reframeCutout = useRef<boolean | null>(null)
  const photo = useMemo(() => chosenPhoto(choice), [choice])
  const previewUrl = useObjectUrl(photo?.full)

  /** Stop any cut-out being made, and hand its memory back. */
  const stop = useCallback(() => {
    run.current?.abort()
    run.current = null
  }, [])
  useEffect(() => stop, [stop])

  const startCutout = useCallback(async (plain: ProcessedPhoto, { asked = false } = {}): Promise<'ready' | 'failed' | 'stopped'> => {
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
      if (signal.aborted) return 'stopped'
      setChoice((c) => (c && c.plain === plain ? { ...c, cutout, outline } : c))
      setCutoutStatus({ state: 'ready' })
      return 'ready'
    } catch (e) {
      if (signal.aborted) return 'stopped'
      const reason: CutoutFailure = e && typeof e === 'object' && 'reason' in e ? (e.reason as CutoutFailure) : 'unavailable'
      if (reason !== 'offline' && reason !== 'no-garment') reportProblem('cut-out failed', e, { reason, asked })
      const message = cutoutFailureMessage(reason)
      setChoice((c) => (c && c.plain === plain ? { ...c, useCutout: false } : c))
      setCutoutStatus({ state: 'failed', message })
      toast(message)
      return 'failed'
    }
  }, [stop])

  const clear = useCallback(() => {
    stop()
    picked.current = null
    setChoice(null)
    setCutoutStatus({ state: 'idle' })
  }, [stop])

  /** A new plain photo replaces whatever was chosen; the cut-out follows if wanted. */
  const setPlain = useCallback(
    (plain: ProcessedPhoto, { cutout = autoCutout }: { cutout?: boolean } = {}) => {
      stop()
      fromSaved.current = false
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
        setPlain(result, reframeCutout.current === null ? undefined : { cutout: reframeCutout.current })
        picked.current = file
        setFile(null)
        return result
      } catch (e) {
        reportProblem('crop: photo not processed', e, { type: file.type, bytes: file.size, rotation })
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
        picked.current = null
        setPlain(await processPhoto(blob, null), options)
      } catch (e) {
        reportProblem('photo not processed', e, { type: blob.type, bytes: blob.size })
        toast.error(e instanceof Error ? e.message : "This photo couldn't be processed.")
      } finally {
        setProcessing(false)
      }
    },
    [setPlain],
  )

  /**
   * Open a photo that's already saved (the uncut original, or a photo never cut out). An outline
   * kept with it is used again, hand edits included; otherwise the background is removed now.
   * Resolves to true once the cut-out can be touched up. If it can't be made, the saved photo stays.
   */
  const openSaved = useCallback(
    async (file: Blob, { cutout: wantCutout }: { cutout: boolean }) => {
      setProcessing(true)
      let plain: ProcessedPhoto
      try {
        stop()
        picked.current = null
        const { splitOutline } = await import('@/services/image/outlineFile')
        const { photo: picture, outline } = await splitOutline(file)
        // Already the right size: keep its bytes rather than compressing it again.
        plain = { ...(await processPhoto(picture, null)), full: picture }
        const cutout = outline && (await (await loadCutout()).composeCutout(plain, outline))
        fromSaved.current = true
        setChoice({ plain, cutout, outline, useCutout: wantCutout })
        setCutoutStatus({ state: cutout ? 'ready' : 'idle' })
        if (cutout || !wantCutout) return !!cutout
      } catch (e) {
        reportProblem('saved photo would not open', e, { bytes: file.size, type: file.type })
        toast.error(e instanceof Error && e.message.includes(' ') ? e.message : "This photo couldn't be opened. Try again.")
        return false
      } finally {
        setProcessing(false)
      }
      const result = await startCutout(plain, { asked: true })
      if (result === 'failed') clear()
      return result === 'ready'
    },
    [clear, startCutout, stop],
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
    async (touched: CutoutMask) => {
      if (!choice) return false
      const plain = choice.plain
      // A touch-up keeps the turn the owner gave the cut-out.
      const turn = choice.outline?.turn
      const outline = turn ? { ...touched, turn } : touched
      try {
        const { composeCutout } = await loadCutout()
        const cutout = await composeCutout(plain, outline)
        setChoice((c) => (c && c.plain === plain ? { ...c, cutout, outline, useCutout: true } : c))
        return true
      } catch (e) {
        reportProblem('touch-up: not applied', e)
        toast("Nothing would be left of the photo. Keep a little more of the garment.")
        return false
      }
    },
    [choice],
  )

  /** Turn the finished cut-out (degrees, clockwise), keeping its touch-ups; the garment is turned on its backing. */
  const turn = useCallback(
    async (degrees: number) => {
      if (!choice?.outline) return false
      const plain = choice.plain
      const outline = { ...choice.outline, turn: ((((degrees + 180) % 360) + 360) % 360) - 180 }
      try {
        const { composeCutout } = await loadCutout()
        const cutout = await composeCutout(plain, outline)
        setChoice((c) => (c && c.plain === plain ? { ...c, cutout, outline, useCutout: true } : c))
        return true
      } catch (e) {
        reportProblem('rotate: not applied', e, { degrees })
        toast.error("The cut-out couldn't be turned. Try again.")
        return false
      }
    },
    [choice],
  )

  /** Saving never waits for a cut-out: stop one that's still being made and keep the plain photo. */
  const settle = useCallback(() => {
    if (cutoutStatus.state === 'working') {
      if (fromSaved.current) {
        clear()
        return null
      }
      stop()
      setChoice((c) => c && { ...c, useCutout: false })
      setCutoutStatus({ state: 'idle' })
    }
    return photo
  }, [clear, cutoutStatus.state, photo, stop])

  /** Put back a photo kept in a draft. */
  const restore = useCallback(
    (saved: PhotoChoice | ProcessedPhoto) => {
      stop()
      picked.current = null
      fromSaved.current = false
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
    openSaved,
    /** File waiting to be cropped (show the cropper while set). */
    file,
    pick: (f: File) => {
      reframeCutout.current = null
      setFile(f)
    },
    /**
     * Crop and turn the chosen photo again: from the whole photo it was cropped from when
     * there is one, otherwise (a saved or restored photo) from the photo itself.
     */
    reframe: (source: Blob | null, keepCutout: boolean) => {
      const whole = source ?? picked.current ?? choice?.plain.full
      if (!whole) return
      reframeCutout.current = keepCutout
      setFile(whole instanceof File ? whole : new File([whole], 'photo', { type: whole.type }))
    },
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
    turn,
    settle,
    clear,
    restore,
  }
}

export type PhotoStep = ReturnType<typeof usePhotoStep>
