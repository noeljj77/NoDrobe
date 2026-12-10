import { dominantPaletteColours } from '@/services/colour/dominantColour'
import { CUTOUT_BACKING, MODEL_LONG_EDGE, isUsableMask, stubSegment, type CutoutFailure } from './cutout'
import { findPlacement, fitScale, refineMask } from './maskTools'
import { THUMB_LONG_EDGE, canvas2d, encodeCanvas, fitWithin, loadImage, resizeTo, type ProcessedPhoto } from './processPhoto'
import type { WorkerRequest, WorkerResponse } from './backgroundRemoval.worker'

export class CutoutError extends Error {
  constructor(readonly reason: CutoutFailure) {
    super(reason)
  }
}

/** Once the model is ready, one photo must not take longer than this (old phones fall back). */
const INFERENCE_TIMEOUT_MS = 45_000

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

const segmentWithModel: Segment = (rgba, width, height, { onDownload }) =>
  new Promise((resolve, reject) => {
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
        if (msg.type === 'result') resolve(new Uint8Array(msg.mask))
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
    const request: WorkerRequest = { id, rgba: rgba.buffer as ArrayBuffer, width, height }
    w.postMessage(request, [request.rgba])
  })

const segmentStub: Segment = async (rgba, width, height) => {
  if (testMode() === 'fail') throw new CutoutError('unavailable')
  return stubSegment(rgba, width, height)
}

/**
 * Remove the background from a processed photo: the garment is cut out with the
 * model's mask (cleaned up, soft edges kept), straightened if it leaned, centred on
 * the oat backing with an even margin, then encoded at the
 * same sizes as any other photo. Throws a CutoutError when the original should be kept.
 */
export async function cutOutPhoto(plain: ProcessedPhoto, options: CutoutOptions = {}): Promise<ProcessedPhoto> {
  const source = await loadImage(plain.full)
  try {
    const width = 'naturalWidth' in source ? source.naturalWidth : source.width
    const height = 'naturalHeight' in source ? source.naturalHeight : source.height

    // The model sees at most 1024 px; the mask is scaled back up (smoothly) afterwards.
    const small = fitWithin(width, height, MODEL_LONG_EDGE)
    const { ctx: smallCtx } = canvas2d(small.width, small.height)
    smallCtx.drawImage(source, 0, 0, small.width, small.height)
    const pixels = smallCtx.getImageData(0, 0, small.width, small.height)

    const segment = testMode() ? segmentStub : segmentWithModel
    const raw = await segment(pixels.data, small.width, small.height, options)
    if (!isUsableMask(raw)) throw new CutoutError('no-garment')
    // Join stripes the model missed, drop specks, fill small holes.
    const mask = refineMask(raw, small.width, small.height)
    const placement = findPlacement(mask, small.width, small.height)

    // Mask as an alpha-only image.
    const { canvas: maskCanvas, ctx: maskCtx } = canvas2d(small.width, small.height)
    const maskImage = maskCtx.createImageData(small.width, small.height)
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

    // On the oat backing: straightened (if it leaned) and centred with an even margin.
    const { canvas: full, ctx: fullCtx } = canvas2d(width, height)
    fullCtx.fillStyle = CUTOUT_BACKING
    fullCtx.fillRect(0, 0, width, height)
    if (placement) {
      const k = width / small.width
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
