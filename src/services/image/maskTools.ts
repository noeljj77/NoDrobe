/**
 * Pure post-processing of a garment mask (one byte per pixel, 0 = background,
 * 255 = garment, soft values at the edges). No canvas, no model, so it's unit tested
 * and runs the same in the worker, the page and Node.
 */

const INSIDE = 128

/** Label 4-connected regions where `test(i)` holds. Returns labels (0 = none) and each region's size. */
function regions(width: number, height: number, test: (i: number) => boolean) {
  const labels = new Int32Array(width * height)
  const sizes: number[] = [0]
  const touchesBorder: boolean[] = [false]
  const stack = new Int32Array(width * height)
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] || !test(start)) continue
    const label = sizes.length
    let size = 0
    let border = false
    let top = 0
    stack[top++] = start
    labels[start] = label
    while (top) {
      const i = stack[--top]!
      size++
      const x = i % width
      const y = (i - x) / width
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) border = true
      const neighbours = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1]
      for (const n of neighbours) {
        if (n >= 0 && !labels[n] && test(n)) {
          labels[n] = label
          stack[top++] = n
        }
      }
    }
    sizes.push(size)
    touchesBorder.push(border)
  }
  return { labels, sizes, touchesBorder }
}

/**
 * Bridge short background gaps that have garment on both sides of them: in each column
 * (gaps up to `vertical` of the garment's height) and each row (up to `horizontal` of its
 * width). Dark stripes on a dark background, or light ones on a light background, are
 * often read as background; this joins them back up. The sideways limit is smaller so
 * the space between trouser legs isn't filled.
 */
export function bridgeGaps(mask: Uint8Array, width: number, height: number, { vertical = 0.07, horizontal = 0.03 } = {}): Uint8Array {
  const out = new Uint8Array(mask)
  let minX = width
  let maxX = -1
  let minY = height
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]! < INSIDE) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return out
  const fill = (lines: number, length: number, index: (line: number, step: number) => number, maxGap: number) => {
    for (let line = 0; line < lines; line++) {
      let lastInside = -1
      for (let step = 0; step < length; step++) {
        if (mask[index(line, step)]! < INSIDE) continue
        const gap = step - lastInside - 1
        if (lastInside >= 0 && gap > 0 && gap <= maxGap) for (let k = lastInside + 1; k < step; k++) out[index(line, k)] = 255
        lastInside = step
      }
    }
  }
  fill(width, height, (x, y) => y * width + x, Math.round((maxY - minY + 1) * vertical))
  fill(height, width, (y, x) => y * width + x, Math.round((maxX - minX + 1) * horizontal))
  return out
}

/**
 * Clean up a mask:
 * - gaps: see bridgeGaps (stripes the model missed);
 * - specks: garment regions smaller than 4% of the largest one are dropped (bits of a
 *   patterned bedsheet or a stray shadow);
 * - holes: background enclosed by the garment and smaller than `maxHole` of the garment
 *   is filled (a light tee on a light background often gets patchy insides).
 * Returns a new mask; soft edge values are kept where nothing changed.
 */
export function refineMask(mask: Uint8Array, width: number, height: number, { maxHole = 0.04 } = {}): Uint8Array {
  const out = new Uint8Array(mask)
  const fg = regions(width, height, (i) => mask[i]! >= INSIDE)
  const largest = Math.max(0, ...fg.sizes)
  if (largest === 0) return out
  let garmentArea = 0
  for (let i = 0; i < out.length; i++) {
    const label = fg.labels[i]!
    if (label && fg.sizes[label]! < largest * 0.04) out[i] = 0
    else if (label) garmentArea++
  }
  const bridged = bridgeGaps(out, width, height)
  out.set(bridged)
  const bg = regions(width, height, (i) => out[i]! < INSIDE)
  for (let i = 0; i < out.length; i++) {
    const label = bg.labels[i]!
    if (label && !bg.touchesBorder[label] && bg.sizes[label]! <= garmentArea * maxHole) out[i] = 255
  }
  return out
}

/** Convex hull (Andrew's monotone chain) of points given as flat [x0, y0, x1, y1, …]. */
export function convexHull(points: number[]): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i < points.length; i += 2) pts.push([points[i]!, points[i + 1]!])
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (pts.length < 3) return pts
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: [number, number][] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: [number, number][] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

export interface Placement {
  /** Rotation (radians) that makes the garment upright; 0 when it already is, or can't safely be turned. */
  angle: number
  /** Centre of the garment in the mask's pixels. */
  cx: number
  cy: number
  /** Size of the garment's box once rotated, in the mask's pixels. */
  width: number
  height: number
}

const MAX_TILT = (20 * Math.PI) / 180
const STEP = (0.5 * Math.PI) / 180

/**
 * Where the garment is and how much it leans. The angle is the one (within ±20°)
 * whose upright box around the garment is smallest, so a shirt photographed a little
 * crooked comes out straight. Garments cut off by the photo's edge aren't turned
 * (turning would tilt the cut edge); they're only centred.
 */
export function findPlacement(mask: Uint8Array, width: number, height: number): Placement | null {
  // Garment edge pixels are enough for the hull; sample the rest sparsely.
  const points: number[] = []
  let edgeContact = 0
  let edgeLength = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const onBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1
      if (onBorder) edgeLength++
      if (mask[i]! < INSIDE) continue
      if (onBorder) edgeContact++
      const isEdge =
        onBorder || mask[i - 1]! < INSIDE || mask[i + 1]! < INSIDE || mask[i - width]! < INSIDE || mask[i + width]! < INSIDE
      if (isEdge) points.push(x + 0.5, y + 0.5)
    }
  }
  if (points.length < 6) return null
  const hull = convexHull(points)

  const boxAt = (angle: number) => {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const [x, y] of hull) {
      const rx = x * cos - y * sin
      const ry = x * sin + y * cos
      if (rx < minX) minX = rx
      if (rx > maxX) maxX = rx
      if (ry < minY) minY = ry
      if (ry > maxY) maxY = ry
    }
    return { minX, maxX, minY, maxY, area: (maxX - minX) * (maxY - minY) }
  }

  let best = { angle: 0, ...boxAt(0) }
  const cutOff = edgeContact / edgeLength > 0.02
  if (!cutOff) {
    for (let a = -MAX_TILT; a <= MAX_TILT + 1e-9; a += STEP) {
      const box = boxAt(a)
      if (box.area < best.area) best = { angle: a, ...box }
    }
    // Only turn when it clearly helps (at least 3% tighter); a straight photo stays as it is.
    if (best.angle !== 0 && best.area > boxAt(0).area * 0.97) best = { angle: 0, ...boxAt(0) }
  }

  // Centre of the rotated box, mapped back to mask coordinates (rotate by -angle).
  const rcx = (best.minX + best.maxX) / 2
  const rcy = (best.minY + best.maxY) / 2
  const cos = Math.cos(-best.angle)
  const sin = Math.sin(-best.angle)
  return {
    angle: best.angle,
    cx: rcx * cos - rcy * sin,
    cy: rcx * sin + rcy * cos,
    width: best.maxX - best.minX,
    height: best.maxY - best.minY,
  }
}

/** Margin around a centred garment, as a share of the frame on each side. */
export const FRAME_MARGIN = 0.07

/**
 * Scale that fits a garment box inside a frame with a margin, never enlarging more
 * than 1.8× (beyond that the photo would look soft).
 */
export function fitScale(box: { width: number; height: number }, frame: { width: number; height: number }, margin = FRAME_MARGIN): number {
  const scale = Math.min((frame.width * (1 - 2 * margin)) / box.width, (frame.height * (1 - 2 * margin)) / box.height)
  return Math.min(scale, 1.8)
}
