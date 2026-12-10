import { describe, expect, it } from 'vitest'
import { bridgeGaps, convexHull, findPlacement, fitScale, refineMask } from './maskTools'

/** A mask drawn by a predicate over (x, y). */
function draw(width: number, height: number, inside: (x: number, y: number) => boolean) {
  const mask = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) mask[y * width + x] = inside(x, y) ? 255 : 0
  return mask
}
const at = (mask: Uint8Array, width: number, x: number, y: number) => mask[y * width + x]

/** A rectangle w × h centred at (cx, cy), turned by `deg` degrees. */
function rotatedRect(width: number, height: number, cx: number, cy: number, w: number, h: number, deg: number) {
  const a = (-deg * Math.PI) / 180
  return draw(width, height, (x, y) => {
    const u = (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)
    const v = (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)
    return Math.abs(u) <= w / 2 && Math.abs(v) <= h / 2
  })
}

describe('bridging gaps', () => {
  it('joins stripes the model read as background', () => {
    // Garment 20–80 wide, 10–90 tall, with background stripes every 10 px (4 px thick).
    const mask = draw(100, 100, (x, y) => x >= 20 && x < 80 && y >= 10 && y < 90 && (y - 10) % 10 >= 4)
    const out = bridgeGaps(mask, 100, 100)
    expect(at(out, 100, 50, 22)).toBe(255)
    expect(at(out, 100, 50, 52)).toBe(255)
    // Outside the garment stays background.
    expect(at(out, 100, 10, 50)).toBe(0)
  })

  it('leaves the space between trouser legs open', () => {
    // Waist across the top, two legs below with a 20 px gap.
    const mask = draw(100, 100, (x, y) => (y >= 10 && y < 25 && x >= 20 && x < 80) || (y >= 25 && y < 95 && ((x >= 20 && x < 40) || (x >= 60 && x < 80))))
    const out = bridgeGaps(mask, 100, 100)
    expect(at(out, 100, 50, 60)).toBe(0)
    expect(at(out, 100, 50, 90)).toBe(0)
  })
})

describe('refining a mask', () => {
  it('drops specks and fills small holes inside the garment', () => {
    const mask = draw(100, 100, (x, y) => {
      const garment = x >= 20 && x < 80 && y >= 20 && y < 80
      const hole = x >= 45 && x < 50 && y >= 45 && y < 50
      const speck = x >= 2 && x < 4 && y >= 2 && y < 4
      return (garment && !hole) || speck
    })
    const out = refineMask(mask, 100, 100)
    expect(at(out, 100, 47, 47)).toBe(255)
    expect(at(out, 100, 3, 3)).toBe(0)
    expect(at(out, 100, 10, 50)).toBe(0)
  })

  it('keeps real openings that reach the edge of the photo', () => {
    // A U shape: the gap between the arms is open at the top.
    const mask = draw(100, 100, (x, y) => (x >= 20 && x < 80 && y >= 60 && y < 90) || (y < 60 && ((x >= 20 && x < 35) || (x >= 65 && x < 80))))
    const out = refineMask(mask, 100, 100)
    expect(at(out, 100, 50, 20)).toBe(0)
  })
})

describe('placing the garment', () => {
  it('finds the hull of a set of points', () => {
    const hull = convexHull([0, 0, 2, 0, 1, 1, 2, 2, 0, 2])
    expect(hull).toHaveLength(4)
  })

  it('straightens a garment photographed at an angle and finds its centre', () => {
    const mask = rotatedRect(200, 250, 110, 120, 80, 120, 12)
    const p = findPlacement(mask, 200, 250)!
    expect((p.angle * 180) / Math.PI).toBeCloseTo(-12, 0)
    expect(p.cx).toBeCloseTo(110, -1)
    expect(p.cy).toBeCloseTo(120, -1)
    expect(p.width).toBeCloseTo(80, -1)
    expect(p.height).toBeCloseTo(120, -1)
  })

  it('leaves a straight photo as it is', () => {
    const p = findPlacement(rotatedRect(200, 250, 100, 125, 80, 120, 0), 200, 250)!
    expect(p.angle).toBe(0)
  })

  it("doesn't turn a garment cut off by the photo's edge", () => {
    const p = findPlacement(rotatedRect(200, 250, 100, 125, 260, 120, 10), 200, 250)!
    expect(p.angle).toBe(0)
  })

  it('fits the garment inside an even margin without enlarging too much', () => {
    expect(fitScale({ width: 500, height: 800 }, { width: 1280, height: 1600 })).toBeCloseTo((1600 * 0.86) / 800)
    expect(fitScale({ width: 100, height: 100 }, { width: 1280, height: 1600 })).toBe(1.8)
  })
})
