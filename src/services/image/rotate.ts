/**
 * Geometry for turning a photo by any angle (pure, so it's unit tested).
 */

const rad = (degrees: number) => (degrees * Math.PI) / 180

/** The box a width × height picture fills once turned by `degrees`. */
export function rotatedSize(width: number, height: number, degrees: number) {
  const c = Math.abs(Math.cos(rad(degrees)))
  const s = Math.abs(Math.sin(rad(degrees)))
  return { width: width * c + height * s, height: width * s + height * c }
}

/**
 * How far a picture (on screen at `media`) must be zoomed so a centred frame (`crop`)
 * still lies entirely on it after turning it by `degrees`: no empty corners.
 */
export function coverZoom(media: { width: number; height: number }, crop: { width: number; height: number }, degrees: number) {
  if (!media.width || !media.height) return 1
  const c = Math.abs(Math.cos(rad(degrees)))
  const s = Math.abs(Math.sin(rad(degrees)))
  return Math.max(1, (crop.width * c + crop.height * s) / media.width, (crop.width * s + crop.height * c) / media.height)
}

/** The largest frame of `aspect` (width ÷ height) that fits both the screen area and the picture turned in quarter steps. */
export function frameSize(media: { width: number; height: number }, area: { width: number; height: number }, aspect: number, quarterTurns: number) {
  const turned = quarterTurns % 2 ? { width: media.height, height: media.width } : media
  const w = Math.min(turned.width, area.width)
  const h = Math.min(turned.height, area.height)
  return w > h * aspect ? { width: h * aspect, height: h } : { width: w, height: w / aspect }
}
