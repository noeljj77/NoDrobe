import { dominantPaletteColours } from '@/services/colour/dominantColour'
import { CUTOUT_BACKING, MODEL_LONG_EDGE, isUsableMask, stubSegment, type CutoutFailure } from './cutout'
import { chooseOutline, findPlacement, fitScale, refineMask, type MaskCandidate } from './maskTools'
import { THUMB_LONG_EDGE, canvas2d, encodeCanvas, fitWithin, loadImage, resizeTo, type ProcessedPhoto } from './processPhoto'
import type { WorkerRequest, WorkerResponse, WorkerStage } from './backgroundRemoval.worker'

export class CutoutError extends Error {
  constructor(readonly reason: CutoutFailure) {
    super(reason)
  }
}

/** Once the model is ready, one photo must not take longer than this (old phones fall back). */
const INFERENCE_TIMEOUT_MS = 60_000

/** Set on a device where running both models in one worker failed (e.g. an iPhone short of memory). */
const FINE_ONLY_KEY = 'nodrobe.cutout.fineOnly'
const fineOnlyDevice = () => {
  try {
    return localStorage.getItem(FINE_ONLY_KEY) === '1'
  } catch {
    return false
  }
}

export interface CutoutOptions {
  /** One-time model download progress, in bytes. */
  onDownload?: (loaded: number, total: number) => void
}

type Segment = (rgba: Uint8ClampedArray, width: number, height: number, options: CutoutOptions) => Promise<Uint8Array>

// Automated tests set this (never in production builds) to skip the 44 MB model.
declare global {
  interface Window {
    __NODROBE_CUTOUT__?: 'stub' | 'fail'
  }
}
const testMode = () =>
  import.meta.env.PROD ? undefined : (window.__NODROBE_CUTOUT__ ?? (import.meta.env.VITE_CUTOUT as 'stub' | 'fail' | undefined))

let worker: Worker | null = null
let modelReady = false
let nextId = 1

function getWorker(): Worker {
  worker ??= new Worker(new URL('./backgroundRemoval.worker.ts', import.meta.url), { type: 'module' })
  return worker
}

/** Free the model's memory (it is reloaded from the browser cache next time). */
export function stopBackgroundRemoval() {
  worker?.terminate()
  worker = null
  modelReady = false
}

type WorkerResult = { mask: Uint8Array } | { candidates: MaskCandidate[] }

const runWorker = (
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  { onDownload }: CutoutOptions,
  stage: WorkerStage,
  guide?: Uint8Array,
) =>
  new Promise<WorkerResult>((resolve, reject) => {
    const w = getWorker()
    const id = nextId++
    let timer: ReturnType<typeof setTimeout> | null = null
    const startTimer = () => {
      timer ??= setTimeout(() => {
        cleanup()
        stopBackgroundRemoval() // an old phone may be out of memory; start fresh next time
        reject(new CutoutError('too-slow'))
      }, INFERENCE_TIMEOUT_MS)
    }
    const cleanup = () => {
      if (timer) clearTimeout(timer)
      w.removeEventListener('message', onMessage)
      w.removeEventListener('error', onError)
    }
    const onMessage = (e: MessageEvent<WorkerResponse>) => {
      const msg = e.data
      if (msg.type === 'progress') onDownload?.(msg.loaded, msg.total)
      else if (msg.type === 'ready') {
        modelReady = true
        startTimer()
      } else if (msg.id === id) {
        cleanup()
        if (msg.type === 'result') resolve({ mask: new Uint8Array(msg.mask) })
        else if (msg.type === 'candidates') resolve({ candidates: msg.masks.map((m, k) => ({ mask: new Uint8Array(m), score: msg.scores[k]! })) })
        else reject(new CutoutError(navigator.onLine ? 'unavailable' : 'offline'))
      }
    }
    const onError = () => {
      cleanup()
      stopBackgroundRemoval()
      reject(new CutoutError(navigator.onLine ? 'unavailable' : 'offline'))
    }
    w.addEventListener('message', onMessage)
    w.addEventListener('error', onError)
    if (modelReady) startTimer()
    const request: WorkerRequest = { id, rgba: rgba.buffer as ArrayBuffer, width, height, stage, guide: guide?.slice().buffer as ArrayBuffer | undefined }
    w.postMessage(request, request.guide ? [request.rgba, request.guide] : [request.rgba])
  })

const maskOf = (r: WorkerResult) => ('mask' in r ? r.mask : r.candidates[0]!.mask)

/**
 * The models one at a time, each in its own short-lived worker, so a phone only ever holds one
 * in memory. If SlimSAM fails, RMBG-1.4's outline is used alone.
 */
async function segmentInTurns(rgba: Uint8ClampedArray, width: number, height: number, options: CutoutOptions) {
  const copy = new Uint8ClampedArray(rgba)
  const fine = maskOf(await runWorker(rgba, width, height, options, 'fine'))
  stopBackgroundRemoval()
  try {
    const result = await runWorker(copy, width, height, options, 'sam', fine)
    return chooseOutline({ mask: fine, score: 1, fine: true }, 'candidates' in result ? result.candidates : [], width, height)
  } catch {
    return fine
  } finally {
    stopBackgroundRemoval()
  }
}

/**
 * Both models in one worker first; if that fails (an error, or the worker crashing, as an iPhone
 * short of memory can), run them in turns instead, and remember that for this device.
 */
const segmentWithModel: Segment = async (rgba, width, height, options) => {
  if (fineOnlyDevice()) return segmentInTurns(rgba, width, height, options)
  const copy = new Uint8ClampedArray(rgba) // the first try hands its pixels to the worker
  try {
    return maskOf(await runWorker(rgba, width, height, options, 'both'))
  } catch (e) {
    if (!navigator.onLine) throw e
    stopBackgroundRemoval()
    const mask = await segmentInTurns(copy, width, height, options)
    try {
      localStorage.setItem(FINE_ONLY_KEY, '1')
    } catch {
      // private browsing: just try both again next time
    }
    return mask
  }
}

const segmentStub: Segment = async (rgba, width, height) => {
  if (testMode() === 'fail') throw new CutoutError('unavailable')
  return stubSegment(rgba, width, height)
}

/** A garment outline at the size the model saw (≤ 1024 px), one byte per pixel. */
export interface CutoutMask {
  data: Uint8Array
  width: number
  height: number
}

/** The photo, at most 1024 px on its long edge, as RGBA pixels. */
export async function photoPixels(blob: Blob): Promise<ImageData> {
  const source = await loadImage(blob)
  try {
    const width = 'naturalWidth' in source ? source.naturalWidth : source.width
    const height = 'naturalHeight' in source ? source.naturalHeight : source.height
    const small = fitWithin(width, height, MODEL_LONG_EDGE)
    const { ctx } = canvas2d(small.width, small.height)
    ctx.drawImage(source, 0, 0, small.width, small.height)
    return ctx.getImageData(0, 0, small.width, small.height)
  } finally {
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
  try {
    const width = 'naturalWidth' in source ? source.naturalWidth : source.width
    const height = 'naturalHeight' in source ? source.naturalHeight : source.height
    const { data: mask, width: mw, height: mh } = outline
    if (!isUsableMask(mask)) throw new CutoutError('no-garment')
    const placement = findPlacement(mask, mw, mh)

    // Mask as an alpha-only image.
    const { canvas: maskCanvas, ctx: maskCtx } = canvas2d(mw, mh)
    const maskImage = maskCtx.createImageData(mw, mh)
    for (let i = 0; i < mask.length; i++) maskImage.data[i * 4 + 3] = mask[i]!
    maskCtx.putImageData(maskImage, 0, 0)

    // Garment only (transparent elsewhere), at full size.
    const { canvas: garment, ctx: garmentCtx } = canvas2d(width, height)
    garmentCtx.drawImage(source, 0, 0, width, height)
    garmentCtx.globalCompositeOperation = 'destination-in'
    garmentCtx.drawImage(maskCanvas, 0, 0, width, height)

    // Colours from the garment alone, so the backing never counts.
    const garmentThumb = resizeTo(garment, THUMB_LONG_EDGE)
    const thumbPixels = garmentThumb.ctx.getImageData(0, 0, garmentThumb.canvas.width, garmentThumb.canvas.height)
    const colours = dominantPaletteColours(thumbPixels.data, thumbPixels.width, thumbPixels.height)

    // On the backing: straightened (if it leaned) and centred with an even margin.
    const { canvas: full, ctx: fullCtx } = canvas2d(width, height)
    fullCtx.fillStyle = CUTOUT_BACKING
    fullCtx.fillRect(0, 0, width, height)
    if (placement) {
      const k = width / mw
      const scale = fitScale({ width: placement.width * k, height: placement.height * k }, { width, height })
      fullCtx.translate(width / 2, height / 2)
      fullCtx.scale(scale, scale)
      fullCtx.rotate(placement.angle)
      fullCtx.translate(-placement.cx * k, -placement.cy * k)
    }
    fullCtx.drawImage(garment, 0, 0)
    fullCtx.setTransform(1, 0, 0, 1, 0, 0)
    const thumb = resizeTo(full, THUMB_LONG_EDGE)

    const [fullBlob, thumbBlob] = await Promise.all([encodeCanvas(full, 0.86), encodeCanvas(thumb.canvas, 0.8)])
    return { full: fullBlob, thumb: thumbBlob, width, height, colours: colours.length ? colours : plain.colours }
  } catch (e) {
    if (e instanceof CutoutError) throw e
    throw new CutoutError(navigator.onLine ? 'unavailable' : 'offline')
  } finally {
    if ('close' in source) source.close()
  }
}

/** Remove the background: find the garment, then compose the cut-out. Throws a CutoutError when the original should be kept. */
export async function cutOutPhoto(plain: ProcessedPhoto, options: CutoutOptions = {}): Promise<{ cutout: ProcessedPhoto; outline: CutoutMask }> {
  const outline = await findGarment(plain, options)
  return { cutout: await composeCutout(plain, outline), outline }
}
