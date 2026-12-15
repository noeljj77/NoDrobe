import { dominantPaletteColours } from '@/services/colour/dominantColour'
import { CUTOUT_BACKING, MODEL_LONG_EDGE, isUsableMask, stubSegment, type CutoutFailure } from './cutout'
import { closedAppLastTime, markRunning } from './crashGuard'
import { findPlacement, fitScale, refineMask } from './maskTools'
import { THUMB_LONG_EDGE, canvas2d, encodeCanvas, freeCanvases, loadImage, resizeTo, type ProcessedPhoto } from './processPhoto'
import { withOutline } from './outlineFile'
import { rotatedSize } from './rotate'
import type { WorkerRequest, WorkerResponse } from './backgroundRemoval.worker'

export class CutoutError extends Error {
  constructor(readonly reason: CutoutFailure) {
    super(reason)
  }
}

/** Once everything is downloaded, one photo must not take longer than this. */
const WORK_TIMEOUT_MS = 40_000
/** Give up on a download that has stood still for this long. */
const STALLED_MS = 25_000

export interface CutoutOptions {
  /** One-time model download progress, in bytes. */
  onDownload?: (loaded: number, total: number) => void
  /** Stops the work and frees its memory (the photo was replaced, or is being saved). */
  signal?: AbortSignal
  /** Asked for by the owner, so try even if it closed the app last time. */
  asked?: boolean
}

type Segment = (rgba: Uint8ClampedArray, width: number, height: number, options: CutoutOptions) => Promise<Uint8Array>

// Automated tests set this (never in production builds) to skip the models.
declare global {
  interface Window {
    __NODROBE_CUTOUT__?: 'stub' | 'fail' | 'hang'
  }
}
const testMode = () =>
  import.meta.env.PROD ? undefined : (window.__NODROBE_CUTOUT__ ?? (import.meta.env.VITE_CUTOUT as 'stub' | 'fail' | 'hang' | undefined))

const segmentWithModel: Segment = (rgba, width, height, { onDownload, signal }) =>
  new Promise<Uint8Array>((resolve, reject) => {
    const worker = new Worker(new URL('./backgroundRemoval.worker.ts', import.meta.url), { type: 'module' })
    let timer: ReturnType<typeof setTimeout>
    const finish = (settle: () => void) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      worker.terminate() // hands all of its memory back
      settle()
    }
    const fail = (reason: CutoutFailure) => finish(() => reject(new CutoutError(reason)))
    const unavailable = () => fail(navigator.onLine ? 'unavailable' : 'offline')
    const giveUpAfter = (ms: number, reason: CutoutFailure) => {
      clearTimeout(timer)
      timer = setTimeout(() => (reason === 'unavailable' ? unavailable() : fail(reason)), ms)
    }
    const onAbort = () => fail('cancelled')
    if (signal?.aborted) return onAbort()
    signal?.addEventListener('abort', onAbort, { once: true })
    worker.onerror = unavailable
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type === 'progress') {
        giveUpAfter(STALLED_MS, 'unavailable')
        onDownload?.(data.loaded, data.total)
      } else if (data.type === 'ready') giveUpAfter(WORK_TIMEOUT_MS, 'too-slow')
      else if (data.type === 'result') finish(() => resolve(new Uint8Array(data.mask)))
      else {
        console.warn('Background removal failed:', data.message)
        unavailable()
      }
    }
    giveUpAfter(STALLED_MS, 'unavailable')
    const request: WorkerRequest = { rgba: rgba.buffer as ArrayBuffer, width, height }
    worker.postMessage(request, [request.rgba])
  })

const segmentStub: Segment = async (rgba, width, height, { signal }) => {
  if (testMode() === 'fail') throw new CutoutError('unavailable')
  if (testMode() === 'hang') await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new CutoutError('cancelled'))))
  return stubSegment(rgba, width, height)
}

/** A garment outline at the size the model saw (≤ 1024 px), one byte per pixel. */
export interface CutoutMask {
  data: Uint8Array
  width: number
  height: number
  /** Degrees the owner turned the finished cut-out by (clockwise), on top of the automatic straightening. */
  turn?: number
}

/** The photo, 1024 px on its long edge (the size the model works at), as RGBA pixels. */
export async function photoPixels(blob: Blob): Promise<ImageData> {
  const source = await loadImage(blob)
  const used: HTMLCanvasElement[] = []
  try {
    const width = 'naturalWidth' in source ? source.naturalWidth : source.width
    const height = 'naturalHeight' in source ? source.naturalHeight : source.height
    const k = MODEL_LONG_EDGE / Math.max(width, height)
    const small = { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
    const { ctx } = canvas2d(small.width, small.height, used)
    ctx.drawImage(source, 0, 0, small.width, small.height)
    return ctx.getImageData(0, 0, small.width, small.height)
  } finally {
    freeCanvases(used)
    if ('close' in source) source.close()
  }
}

/** Find the garment's outline (cleaned up: stripes joined, specks dropped, small holes filled). */
export async function findGarment(plain: ProcessedPhoto, options: CutoutOptions = {}): Promise<CutoutMask> {
  try {
    const pixels = await photoPixels(plain.full)
    const segment = testMode() ? segmentStub : segmentWithModel
    const raw = await segment(pixels.data, pixels.width, pixels.height, options)
    if (!isUsableMask(raw)) throw new CutoutError('no-garment')
    return { data: refineMask(raw, pixels.width, pixels.height), width: pixels.width, height: pixels.height }
  } catch (e) {
    if (e instanceof CutoutError) throw e
    throw new CutoutError(navigator.onLine ? 'unavailable' : 'offline')
  }
}

/**
 * The cut-out photo from an outline: the garment alone (soft edges kept), straightened if it
 * leaned, centred on the photo backing with an even margin, encoded at the same sizes as any
 * other photo. Also used after the owner touches the outline up by hand.
 */
export async function composeCutout(plain: ProcessedPhoto, outline: CutoutMask): Promise<ProcessedPhoto> {
  const source = await loadImage(plain.full)
  const used: HTMLCanvasElement[] = []
  try {
    const width = 'naturalWidth' in source ? source.naturalWidth : source.width
    const height = 'naturalHeight' in source ? source.naturalHeight : source.height
    const { data: mask, width: mw, height: mh } = outline
    if (!isUsableMask(mask)) throw new CutoutError('no-garment')
    const placement = findPlacement(mask, mw, mh)

    // Mask as an alpha-only image.
    const { canvas: maskCanvas, ctx: maskCtx } = canvas2d(mw, mh, used)
    const maskImage = maskCtx.createImageData(mw, mh)
    for (let i = 0; i < mask.length; i++) maskImage.data[i * 4 + 3] = mask[i]!
    maskCtx.putImageData(maskImage, 0, 0)

    // Garment only (transparent elsewhere), at full size.
    const { canvas: garment, ctx: garmentCtx } = canvas2d(width, height, used)
    garmentCtx.drawImage(source, 0, 0, width, height)
    garmentCtx.globalCompositeOperation = 'destination-in'
    garmentCtx.drawImage(maskCanvas, 0, 0, width, height)

    // Colours from the garment alone, so the backing never counts.
    const garmentThumb = resizeTo(garment, THUMB_LONG_EDGE, used)
    const thumbPixels = garmentThumb.ctx.getImageData(0, 0, garmentThumb.canvas.width, garmentThumb.canvas.height)
    const colours = dominantPaletteColours(thumbPixels.data, thumbPixels.width, thumbPixels.height)

    // On the backing: straightened (if it leaned) and centred with an even margin.
    const { canvas: full, ctx: fullCtx } = canvas2d(width, height, used)
    fullCtx.fillStyle = CUTOUT_BACKING
    fullCtx.fillRect(0, 0, width, height)
    if (placement) {
      const k = width / mw
      // The owner's own turn goes on top of the automatic straightening, and the garment is fitted turned.
      const turn = outline.turn ?? 0
      const box = rotatedSize(placement.width * k, placement.height * k, turn)
      const scale = fitScale(box, { width, height })
      fullCtx.translate(width / 2, height / 2)
      fullCtx.scale(scale, scale)
      fullCtx.rotate(placement.angle + (turn * Math.PI) / 180)
      fullCtx.translate(-placement.cx * k, -placement.cy * k)
    }
    fullCtx.drawImage(garment, 0, 0)
    fullCtx.setTransform(1, 0, 0, 1, 0, 0)
    const thumb = resizeTo(full, THUMB_LONG_EDGE, used)

    const [fullBlob, thumbBlob] = await Promise.all([encodeCanvas(full, 0.86), encodeCanvas(thumb.canvas, 0.8)])
    return {
      full: fullBlob,
      thumb: thumbBlob,
      width,
      height,
      colours: colours.length ? colours : plain.colours,
      original: withOutline(plain.full, outline), // so it can be touched up again once saved
    }
  } catch (e) {
    if (e instanceof CutoutError) throw e
    throw new CutoutError(navigator.onLine ? 'unavailable' : 'offline')
  } finally {
    freeCanvases(used)
    if ('close' in source) source.close()
  }
}

let queue: Promise<unknown> = Promise.resolve()

/**
 * Remove the background: find the garment, then compose the cut-out. Photos wait their turn, so
 * the phone only ever works on one. Throws a CutoutError when the original should be kept.
 */
export function cutOutPhoto(plain: ProcessedPhoto, options: CutoutOptions = {}): Promise<{ cutout: ProcessedPhoto; outline: CutoutMask }> {
  const turn = queue.then(async () => {
    if (options.signal?.aborted) throw new CutoutError('cancelled')
    if (!options.asked && closedAppLastTime()) throw new CutoutError('crashed')
    const finished = markRunning()
    try {
      const outline = await findGarment(plain, options)
      return { cutout: await composeCutout(plain, outline), outline }
    } finally {
      finished()
    }
  })
  queue = turn.catch(() => {})
  return turn
}
