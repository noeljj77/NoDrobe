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

export interface MaskShape {
  /** Share of the image that is garment. */
  coverage: number
  /** Share of the garment in its largest connected piece (1 = one piece). */
  largest: number
  /** Garment area over the area of its convex hull: low when bits of background stick out. */
  solidity: number
  /** Outline length relative to the garment's size: high when the edge is ragged. */
  roughness: number
  /** Share of the photo's edge the mask runs along: high when it has caught the background. */
  border: number
}

/** Shape measures used to tell a clean garment outline from one with background caught in it. */
export function maskShape(mask: Uint8Array, width: number, height: number): MaskShape {
  const on = (i: number) => mask[i]! >= INSIDE
  let area = 0
  let edge = 0
  const edgePoints: number[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (!on(i)) continue
      area++
      const isEdge = x === 0 || y === 0 || x === width - 1 || y === height - 1 || !on(i - 1) || !on(i + 1) || !on(i - width) || !on(i + width)
      if (isEdge) {
        edge++
        edgePoints.push(x, y)
      }
    }
  }
  if (!area) return { coverage: 0, largest: 0, solidity: 0, roughness: 0, border: 0 }
  let border = 0
  for (let x = 0; x < width; x++) border += Number(on(x)) + Number(on((height - 1) * width + x))
  for (let y = 0; y < height; y++) border += Number(on(y * width)) + Number(on(y * width + width - 1))
  const { sizes } = regions(width, height, on)
  const hull = convexHull(edgePoints)
  let twiceHullArea = 0
  for (let i = 0; i < hull.length; i++) {
    const [x1, y1] = hull[i]!
    const [x2, y2] = hull[(i + 1) % hull.length]!
    twiceHullArea += x1 * y2 - x2 * y1
  }
  const hullArea = Math.abs(twiceHullArea) / 2
  return {
    coverage: area / (width * height),
    largest: Math.max(...sizes) / area,
    solidity: Math.min(1, area / Math.max(1, hullArea)),
    roughness: edge / Math.sqrt(area),
    border: border / (2 * (width + height)),
  }
}

export interface MaskCandidate {
  mask: Uint8Array
  /** The model's own confidence, 0–1 (1 for a model that gives none). */
  score: number
}

/**
 * How clean a candidate outline looks: confident, one solid piece, smooth edge, clear of the
 * photo's edges (the owner frames the garment). On patterned bedsheets the segmentation
 * model can keep bits of the pattern; those outlines are ragged, less solid or run to the photo's
 * edge, so they lose to a clean one.
 */
export function maskQuality(candidate: MaskCandidate, width: number, height: number): number {
  const shape = maskShape(candidate.mask, width, height)
  if (shape.coverage < 0.03 || shape.coverage > 0.97) return 0
  return ((candidate.score * shape.solidity * shape.largest) / (1 + shape.roughness / 20)) * (1 - shape.border) ** 4
}

/** Overlap of two masks (intersection over union). */
export function maskOverlap(a: Uint8Array, b: Uint8Array): number {
  let both = 0
  let either = 0
  for (let i = 0; i < a.length; i++) {
    const p = a[i]! >= INSIDE
    const q = b[i]! >= INSIDE
    if (p && q) both++
    if (p || q) either++
  }
  return either ? both / either : 0
}

/** The cleanest of several candidate masks (null when none looks like a garment). */
export function pickCleanest(candidates: readonly MaskCandidate[], width: number, height: number): Uint8Array | null {
  let best: Uint8Array | null = null
  let bestQuality = 0
  for (const c of candidates) {
    const q = maskQuality(c, width, height)
    if (q > bestQuality) {
      bestQuality = q
      best = c.mask
    }
  }
  return best
}

/**
 * Where to point the "segment what's here" model: the middle of the crop and a small cross
 * around it, each moved onto the nearest garment pixel of a first rough outline (`guide`) when
 * it falls on background, e.g. between trouser legs. Without a guide, the points stay put.
 */
export function guidePoints(width: number, height: number, guide?: Uint8Array | null): [number, number][] {
  const base: [number, number][] = [
    [width / 2, height / 2],
    [width / 2, height * 0.38],
    [width / 2, height * 0.62],
    [width * 0.4, height / 2],
    [width * 0.6, height / 2],
  ].map(([x, y]) => [Math.round(x!), Math.round(y!)])
  if (!guide) return base
  const reach = Math.round(Math.min(width, height) * 0.2)
  const step = Math.max(1, Math.round(Math.min(width, height) / 160))
  return base.map(([px, py]) => {
    if (guide[py * width + px]! >= INSIDE) return [px, py]
    let best: [number, number] | null = null
    let bestDistance = Infinity
    for (let dy = -reach; dy <= reach; dy += step) {
      for (let dx = -reach; dx <= reach; dx += step) {
        const x = px + dx
        const y = py + dy
        if (x < 0 || y < 0 || x >= width || y >= height) continue
        const d = dx * dx + dy * dy
        if (d < bestDistance && guide[y * width + x]! >= INSIDE) {
          bestDistance = d
          best = [x, y]
        }
      }
    }
    return best ?? [px, py]
  })
}

/**
 * Paint a brush stroke into a mask in place, from (x0, y0) to (x1, y1), with a slightly soft
 * edge: `keep` restores the garment (255), otherwise it erases (0). Coordinates are mask pixels.
 * Returns the bounding box that changed.
 */
export function paintStroke(
  mask: Uint8Array,
  width: number,
  height: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  radius: number,
  keep: boolean,
): { x: number; y: number; w: number; h: number } {
  const x0 = Math.max(0, Math.floor(Math.min(from.x, to.x) - radius - 1))
  const y0 = Math.max(0, Math.floor(Math.min(from.y, to.y) - radius - 1))
  const x1 = Math.min(width - 1, Math.ceil(Math.max(from.x, to.x) + radius + 1))
  const y1 = Math.min(height - 1, Math.ceil(Math.max(from.y, to.y) + radius + 1))
  const dx = to.x - from.x
  const dy = to.y - from.y
  const lengthSq = dx * dx + dy * dy
  const soft = Math.max(1, radius * 0.25)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      // Distance from the pixel to the stroke's segment.
      const t = lengthSq ? Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / lengthSq)) : 0
      const d = Math.hypot(x - (from.x + t * dx), y - (from.y + t * dy))
      if (d >= radius) continue
      const strength = Math.min(1, (radius - d) / soft)
      const i = y * width + x
      const current = mask[i]!
      mask[i] = Math.round(keep ? current + (255 - current) * strength : current * (1 - strength))
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/** Soften a hard-edged mask (a small box blur), so an outline scaled up from low resolution doesn't look stepped. */
export function featherMask(mask: Uint8Array, width: number, height: number, radius = 2): Uint8Array {
  const pass = (src: Uint8Array, horizontal: boolean) => {
    const out = new Uint8Array(src.length)
    const n = 2 * radius + 1
    for (let a = 0; a < (horizontal ? height : width); a++) {
      for (let b = 0; b < (horizontal ? width : height); b++) {
        let sum = 0
        for (let k = -radius; k <= radius; k++) {
          const c = Math.min(Math.max(b + k, 0), (horizontal ? width : height) - 1)
          sum += src[horizontal ? a * width + c : c * width + a]!
        }
        out[horizontal ? a * width + b : b * width + a] = Math.round(sum / n)
      }
    }
    return out
  }
  return pass(pass(mask, true), false)
}

/** RGB samples of an RGBA image shrunk by averaging (no canvas needed, so it runs in any worker). */
export function shrinkRgb(rgba: ArrayLike<number>, width: number, height: number, toWidth: number, toHeight: number): Float32Array {
  const out = new Float32Array(toWidth * toHeight * 3)
  for (let y = 0; y < toHeight; y++) {
    const y0 = Math.floor((y * height) / toHeight)
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / toHeight))
    for (let x = 0; x < toWidth; x++) {
      const x0 = Math.floor((x * width) / toWidth)
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / toWidth))
      let r = 0
      let g = 0
      let b = 0
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * width + sx) * 4
          r += rgba[i]!
          g += rgba[i + 1]!
          b += rgba[i + 2]!
        }
      }
      const count = (y1 - y0) * (x1 - x0)
      out.set([r / count, g / count, b / count], (y * toWidth + x) * 3)
    }
  }
  return out
}

/** A mask at another size, blending between neighbours. */
export function resizeMask(mask: Uint8Array, width: number, height: number, toWidth: number, toHeight: number): Uint8Array {
  const out = new Uint8Array(toWidth * toHeight)
  for (let y = 0; y < toHeight; y++) {
    const fy = Math.min(height - 1, Math.max(0, ((y + 0.5) * height) / toHeight - 0.5))
    const y0 = Math.floor(fy)
    const y1 = Math.min(height - 1, y0 + 1)
    for (let x = 0; x < toWidth; x++) {
      const fx = Math.min(width - 1, Math.max(0, ((x + 0.5) * width) / toWidth - 0.5))
      const x0 = Math.floor(fx)
      const x1 = Math.min(width - 1, x0 + 1)
      const top = mask[y0 * width + x0]! * (1 - fx + x0) + mask[y0 * width + x1]! * (fx - x0)
      const bottom = mask[y1 * width + x0]! * (1 - fx + x0) + mask[y1 * width + x1]! * (fx - x0)
      out[y * toWidth + x] = Math.round(top * (1 - fy + y0) + bottom * (fy - y0))
    }
  }
  return out
}

/**
 * The final outline from MobileSAM's candidates. On a plain background the rough outline is
 * right about which part is the garment, so the candidate that agrees with it wins (the whole
 * shirt, not just its print). On a patterned sheet it agrees with none, and the cleanest wins.
 * The winner's stepped edge is softened. The rough outline itself is only a last resort.
 */
export function chooseOutline(rough: Uint8Array, candidates: readonly MaskCandidate[], width: number, height: number): Uint8Array {
  let picked: Uint8Array | null = null
  let overlap = 0.8
  for (const { mask } of candidates) {
    const o = maskOverlap(mask, rough)
    if (o > overlap && maskShape(mask, width, height).border < 0.3) {
      overlap = o
      picked = mask
    }
  }
  picked ??= pickCleanest(candidates, width, height)
  return picked ? featherMask(picked, width, height, Math.max(1, Math.round(Math.max(width, height) / 512))) : rough
}
