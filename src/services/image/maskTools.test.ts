import { describe, expect, it } from 'vitest'
import { bridgeGaps, chooseOutline, convexHull, featherMask, findPlacement, fitScale, guidePoints, maskShape, paintStroke, pickCleanest, refineMask, resizeMask, shrinkRgb } from './maskTools'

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

describe('picking the cleanest outline', () => {
  const W = 200
  const H = 200
  // A T-shirt-ish shape: body plus sleeves.
  const shirt = (x: number, y: number) => (x >= 60 && x < 140 && y >= 50 && y < 170) || (y >= 50 && y < 90 && x >= 30 && x < 170)
  // The same shirt with round bits of a patterned bedsheet stuck to it.
  const withPattern = (x: number, y: number) =>
    shirt(x, y) || (x - 30) ** 2 + (y - 140) ** 2 < 22 ** 2 || (x - 165) ** 2 + (y - 125) ** 2 < 18 ** 2 || (x - 100) ** 2 + (y - 185) ** 2 < 12 ** 2 || (x % 23 < 3 && y > 170)

  it('measures a clean garment as one solid piece', () => {
    const shape = maskShape(draw(W, H, shirt), W, H)
    expect(shape.largest).toBe(1)
    expect(shape.solidity).toBeGreaterThan(0.75)
  })

  it('prefers the clean outline over one with the bedsheet caught in it, even if less confident', () => {
    const clean = draw(W, H, shirt)
    const messy = draw(W, H, withPattern)
    expect(maskShape(messy, W, H).solidity).toBeLessThan(maskShape(clean, W, H).solidity)
    expect(pickCleanest([{ mask: messy, score: 1 }, { mask: clean, score: 0.95 }], W, H)).toBe(clean)
  })

  it('rejects an outline that runs along the edges of the photo (the background)', () => {
    const background = draw(W, H, (x, y) => !shirt(x, y))
    const clean = draw(W, H, shirt)
    expect(maskShape(background, W, H).border).toBe(1)
    expect(pickCleanest([{ mask: background, score: 1 }, { mask: clean, score: 0.8 }], W, H)).toBe(clean)
  })

  it('takes the whole garment, not just its print, when the rough outline agrees', () => {
    const print = draw(W, H, (x, y) => (x - 100) ** 2 + (y - 110) ** 2 < 25 ** 2)
    const whole = draw(W, H, shirt)
    const outline = chooseOutline(whole, [{ mask: print, score: 1 }, { mask: whole, score: 0.7 }], W, H)
    expect(at(outline, W, 45, 70)).toBe(255)
  })

  it('keeps the gap between trouser legs open when one outline fills it', () => {
    const legs = draw(W, H, (x, y) => (y >= 20 && y < 50 && x >= 50 && x < 150) || (y >= 50 && y < 190 && ((x >= 50 && x < 90) || (x >= 110 && x < 150))))
    const filled = draw(W, H, (x, y) => x >= 50 && x < 150 && y >= 20 && y < 190)
    expect(at(chooseOutline(legs, [{ mask: filled, score: 1 }, { mask: legs, score: 0.9 }], W, H), W, 100, 120)).toBe(0)
  })

  it('takes the cleanest outline when the rough one caught the whole bedsheet', () => {
    const sheet = new Uint8Array(W * H).fill(255)
    const outline = chooseOutline(sheet, [{ mask: sheet, score: 1 }, { mask: draw(W, H, shirt), score: 0.9 }], W, H)
    expect(at(outline, W, 100, 100)).toBe(255)
    expect(at(outline, W, 5, 5)).toBe(0)
  })

  it('ignores empty and whole-photo masks', () => {
    expect(pickCleanest([{ mask: new Uint8Array(W * H), score: 1 }, { mask: new Uint8Array(W * H).fill(255), score: 1 }], W, H)).toBeNull()
  })
})

describe('touch-up brush', () => {
  it('erases along a stroke and leaves the rest', () => {
    const mask = new Uint8Array(100 * 100).fill(255)
    paintStroke(mask, 100, 100, { x: 10, y: 50 }, { x: 90, y: 50 }, 6, false)
    expect(at(mask, 100, 50, 50)).toBe(0)
    expect(at(mask, 100, 20, 52)).toBe(0)
    expect(at(mask, 100, 50, 70)).toBe(255)
  })

  it('restores the garment, softly at the edge', () => {
    const mask = new Uint8Array(100 * 100)
    paintStroke(mask, 100, 100, { x: 50, y: 50 }, { x: 50, y: 50 }, 10, true)
    expect(at(mask, 100, 50, 50)).toBe(255)
    const edge = at(mask, 100, 59, 50)!
    expect(edge).toBeGreaterThan(0)
    expect(edge).toBeLessThan(255)
    expect(at(mask, 100, 70, 50)).toBe(0)
  })

  it('stays inside the image', () => {
    const mask = new Uint8Array(20 * 20)
    const box = paintStroke(mask, 20, 20, { x: -5, y: -5 }, { x: 2, y: 2 }, 4, true)
    expect(box.x).toBe(0)
    expect(at(mask, 20, 1, 1)).toBe(255)
  })
})

describe('pointing at the garment', () => {
  it('uses the middle of the crop without a rough outline', () => {
    expect(guidePoints(100, 200)[0]).toEqual([50, 100])
  })

  it('moves points that land between trouser legs onto a leg', () => {
    // Two legs, x 20–40 and 60–80, with a gap in the middle.
    const legs = draw(100, 200, (x, y) => y >= 20 && y < 190 && ((x >= 20 && x < 40) || (x >= 60 && x < 80)))
    for (const [x, y] of guidePoints(100, 200, legs)) expect(legs[y * 100 + x]).toBe(255)
  })
})

describe('feathering', () => {
  it('softens the edge and keeps the inside and outside', () => {
    const mask = draw(40, 40, (x) => x >= 20)
    const soft = featherMask(mask, 40, 40, 2)
    expect(at(soft, 40, 5, 20)).toBe(0)
    expect(at(soft, 40, 35, 20)).toBe(255)
    const edge = at(soft, 40, 20, 20)!
    expect(edge).toBeGreaterThan(0)
    expect(edge).toBeLessThan(255)
  })
})

describe('resizing without a canvas', () => {
  it('shrinks a photo by averaging', () => {
    const rgba = [0, 0, 0, 255, 100, 50, 20, 255, 0, 0, 0, 255, 100, 50, 20, 255]
    expect([...shrinkRgb(rgba, 2, 2, 1, 1)]).toEqual([50, 25, 10])
  })

  it('enlarges a mask, keeping inside and outside', () => {
    const big = resizeMask(Uint8Array.from([0, 255]), 2, 1, 20, 4)
    expect(at(big, 20, 0, 2)).toBe(0)
    expect(at(big, 20, 19, 2)).toBe(255)
  })
})
