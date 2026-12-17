import { dominantPaletteColours } from '@/services/colour/dominantColour'
import { rotatedSize } from './rotate'

export interface PixelCrop {
  x: number
  y: number
  width: number
  height: number
}

export interface ProcessedPhoto {
  full: Blob
  thumb: Blob
  width: number
  height: number
  /** Suggested palette colours, most prominent first. */
  colours: string[]
  /** For a cut-out: the uncut photo it was made from (detail size), kept so the owner can switch back. */
  original?: Blob
}

/** Long edge of the stored detail photo, and of the grid thumbnail. */
export const FULL_LONG_EDGE = 1600
export const THUMB_LONG_EDGE = 480
/** Working resolution cap: keeps canvases well inside iOS memory limits. */
const WORKING_LONG_EDGE = 3200

/** Scale (w, h) to fit inside a square of `maxLong`, never upscaling. */
export function fitWithin(width: number, height: number, maxLong: number): { width: number; height: number } {
  const scale = Math.min(1, maxLong / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

type Source = ImageBitmap | HTMLImageElement

/** Decode a photo, honouring its EXIF orientation. */
export async function loadImage(file: Blob): Promise<Source> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // Fall through to <img> decoding (older Safari, unusual formats).
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error("This photo couldn't be read. Try a JPEG or PNG, or take the photo again.")
  } finally {
    URL.revokeObjectURL(url)
  }
}

const sizeOf = (s: Source) =>
  s instanceof HTMLImageElement ? { width: s.naturalWidth, height: s.naturalHeight } : { width: s.width, height: s.height }

/**
 * A drawing surface. Pass `used` to collect it, then `freeCanvases(used)` when done:
 * iPhones cap the memory all canvases share, and a scratch canvas left for the garbage
 * collector keeps its share for a long time, so after a few photos new ones come back blank.
 */
export function canvas2d(width: number, height: number, used?: HTMLCanvasElement[]) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  used?.push(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Image processing is not available in this browser.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

/** Give canvases' memory back at once (see canvas2d). */
export function freeCanvases(canvases: HTMLCanvasElement[]) {
  for (const c of canvases.splice(0)) {
    c.width = 0
    c.height = 0
  }
}

/**
 * Rotate by any angle at a capped working resolution, onto the box the turned photo fills
 * (react-easy-crop's crop coordinates use the same box). Returns the canvas and the scale
 * applied, so crop coordinates (in full-resolution pixels of that box) can be mapped onto it.
 */
function rotatedWorkingCanvas(source: Source, rotation: number, used: HTMLCanvasElement[]) {
  const { width, height } = sizeOf(source)
  const turned = rotatedSize(width, height, rotation)
  const rw = Math.max(1, Math.round(turned.width))
  const rh = Math.max(1, Math.round(turned.height))
  const target = fitWithin(rw, rh, WORKING_LONG_EDGE)
  const scale = target.width / rw
  const { canvas, ctx } = canvas2d(target.width, target.height, used)
  if (rotation % 90 !== 0) {
    // Any corner the frame still reaches beyond the photo is white, never black.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, target.width, target.height)
  }
  ctx.translate(target.width / 2, target.height / 2)
  ctx.rotate((rotation * Math.PI) / 180)
  const dw = width * scale
  const dh = height * scale
  ctx.drawImage(source, -dw / 2, -dh / 2, dw, dh)
  return { canvas, scale }
}

export function resizeTo(src: HTMLCanvasElement, maxLong: number, used?: HTMLCanvasElement[]) {
  const size = fitWithin(src.width, src.height, maxLong)
  const { canvas, ctx } = canvas2d(size.width, size.height, used)
  ctx.drawImage(src, 0, 0, size.width, size.height)
  return { canvas, ctx }
}

/** Encode as WebP where the browser can, otherwise JPEG (older iOS Safari can't encode WebP). */
export async function encodeCanvas(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const toBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  const webp = await toBlob('image/webp')
  if (webp && webp.type === 'image/webp') return webp
  const jpeg = await toBlob('image/jpeg')
  if (jpeg) return jpeg
  throw new Error("The photo couldn't be compressed. Try again.")
}

/** The middle of a photo at 3:4 portrait, the shape the cropper frames pieces at. */
export function portraitArea(width: number, height: number) {
  const w = Math.min(width, Math.round((height * 3) / 4))
  const h = Math.min(height, Math.round((w * 4) / 3))
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h }
}

/**
 * Crop, rotate, resize and compress a photo into a detail image and a thumbnail.
 * `crop` is in the photo's pixels; 'portrait' takes the middle at 3:4; null keeps all of it.
 */
export async function processPhoto(file: Blob, crop: PixelCrop | 'portrait' | null, rotation = 0): Promise<ProcessedPhoto> {
  const source = await loadImage(file)
  const used: HTMLCanvasElement[] = []
  try {
    const { canvas: rotated, scale } = rotatedWorkingCanvas(source, rotation, used)
    const area = crop === 'portrait'
      ? portraitArea(rotated.width, rotated.height)
      : crop
      ? {
          x: Math.max(0, Math.round(crop.x * scale)),
          y: Math.max(0, Math.round(crop.y * scale)),
          width: Math.max(1, Math.round(crop.width * scale)),
          height: Math.max(1, Math.round(crop.height * scale)),
        }
      : { x: 0, y: 0, width: rotated.width, height: rotated.height }
    area.width = Math.min(area.width, rotated.width - area.x)
    area.height = Math.min(area.height, rotated.height - area.y)

    const { canvas: cropped, ctx } = canvas2d(area.width, area.height, used)
    ctx.drawImage(rotated, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height)

    const full = resizeTo(cropped, FULL_LONG_EDGE, used)
    const thumb = resizeTo(full.canvas, THUMB_LONG_EDGE, used)
    const pixels = thumb.ctx.getImageData(0, 0, thumb.canvas.width, thumb.canvas.height)

    const [fullBlob, thumbBlob] = await Promise.all([encodeCanvas(full.canvas, 0.86), encodeCanvas(thumb.canvas, 0.8)])
    return {
      full: fullBlob,
      thumb: thumbBlob,
      width: full.canvas.width,
      height: full.canvas.height,
      colours: dominantPaletteColours(pixels.data, pixels.width, pixels.height),
    }
  } finally {
    freeCanvases(used)
    if ('close' in source) source.close()
  }
}
