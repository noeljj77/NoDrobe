/**
 * Pure helpers for background removal (no canvas, no model), so the rules are unit tested.
 */

/** The photo backing every cut-out is placed on (design token `--c-well`, light theme). */
export const CUTOUT_BACKING = '#ECEBE8'

/** Longest edge sent to the model. MobileSAM works at 1024 px; anything larger only costs memory. */
export const MODEL_LONG_EDGE = 1024

/** Share of the image the mask marks as garment (alpha of at least half). */
export function maskCoverage(mask: ArrayLike<number>): number {
  if (mask.length === 0) return 0
  let inside = 0
  for (let i = 0; i < mask.length; i++) if (mask[i]! >= 128) inside++
  return inside / mask.length
}

/**
 * A mask that keeps almost nothing, or almost everything, means the model couldn't
 * tell the garment from the background: keep the original photo instead.
 */
export function isUsableMask(mask: ArrayLike<number>): boolean {
  const coverage = maskCoverage(mask)
  return coverage >= 0.03 && coverage <= 0.97
}

export type CutoutFailure = 'offline' | 'unavailable' | 'too-slow' | 'no-garment' | 'crashed' | 'cancelled'

/** Why a cut-out didn't happen, in calm words. The original photo is always kept. */
export function cutoutFailureMessage(reason: CutoutFailure): string {
  switch (reason) {
    case 'offline':
      return 'Kept your original photo. Background removal needs a connection the first time.'
    case 'too-slow':
      return 'Kept your original photo. Removing the background took too long on this phone.'
    case 'no-garment':
      return "Kept your original photo. The piece couldn't be told apart from the background."
    case 'crashed':
      return 'Kept your original photo. Removing the background closed the app last time. Tap Cut out to try again.'
    default:
      return "Kept your original photo. Background removal isn't available right now."
  }
}

/**
 * Stand-in segmentation for automated tests (no model download): every pixel that
 * differs clearly from the top-left corner's colour is treated as garment.
 */
export function stubSegment(rgba: ArrayLike<number>, width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height)
  const [r0, g0, b0] = [rgba[0]!, rgba[1]!, rgba[2]!]
  for (let i = 0; i < width * height; i++) {
    const d = Math.abs(rgba[i * 4]! - r0) + Math.abs(rgba[i * 4 + 1]! - g0) + Math.abs(rgba[i * 4 + 2]! - b0)
    mask[i] = d > 48 ? 255 : 0
  }
  return mask
}
