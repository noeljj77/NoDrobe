import { describe, expect, it } from 'vitest'
import { coverZoom, frameSize, rotatedSize } from './rotate'

describe('rotatedSize', () => {
  it('swaps sides at a quarter turn and grows in between', () => {
    expect(rotatedSize(400, 500, 0)).toEqual({ width: 400, height: 500 })
    const q = rotatedSize(400, 500, 90)
    expect(q.width).toBeCloseTo(500)
    expect(q.height).toBeCloseTo(400)
    const tilted = rotatedSize(400, 500, 10)
    expect(tilted.width).toBeGreaterThan(400)
    expect(tilted.height).toBeGreaterThan(500)
  })
})

describe('coverZoom', () => {
  const media = { width: 400, height: 500 }
  const crop = { width: 400, height: 500 }
  it('needs no zoom when straight or turned a quarter with room to spare', () => {
    expect(coverZoom(media, crop, 0)).toBe(1)
    expect(coverZoom({ width: 300, height: 300 }, { width: 240, height: 300 }, 0)).toBe(1)
  })
  it('zooms in more the further the photo is turned', () => {
    const small = coverZoom(media, crop, 3)
    const big = coverZoom(media, crop, 15)
    expect(small).toBeGreaterThan(1)
    expect(big).toBeGreaterThan(small)
    expect(coverZoom(media, crop, -15)).toBeCloseTo(big)
  })
  it('keeps every corner of the frame on the turned photo', () => {
    const deg = 12
    const z = coverZoom(media, crop, deg)
    const r = (deg * Math.PI) / 180
    for (const [x, y] of [[-200, -250], [200, -250], [200, 250], [-200, 250]] as const) {
      // The frame's corner in the photo's own (unturned, zoomed) frame of reference
      const px = x * Math.cos(r) + y * Math.sin(r)
      const py = -x * Math.sin(r) + y * Math.cos(r)
      expect(Math.abs(px)).toBeLessThanOrEqual((media.width * z) / 2 + 1e-6)
      expect(Math.abs(py)).toBeLessThanOrEqual((media.height * z) / 2 + 1e-6)
    }
  })
})

describe('frameSize', () => {
  it('fits the frame to the photo and the screen', () => {
    expect(frameSize({ width: 393, height: 491 }, { width: 393, height: 600 }, 0.8, 0)).toEqual({ width: 392.8, height: 491 })
    const turned = frameSize({ width: 393, height: 295 }, { width: 393, height: 600 }, 0.8, 1)
    // Turned, the photo is 295 wide: the frame takes its width
    expect(turned.width).toBeCloseTo(295)
    expect(turned.height).toBeCloseTo(368.75)
  })
})
