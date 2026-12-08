import { describe, expect, it } from 'vitest'
import { dominantPaletteColours } from './dominantColour'

function image(w: number, h: number, paint: (x: number, y: number) => [number, number, number, number?]) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = paint(x, y)
      data.set([r, g, b, a], (y * w + x) * 4)
    }
  return data
}

describe('dominantPaletteColours', () => {
  it('finds a navy garment on a white background', () => {
    const w = 100
    const h = 125
    const data = image(w, h, (x, y) => (x > 25 && x < 75 && y > 25 && y < 100 ? [25, 35, 70] : [250, 250, 250]))
    expect(dominantPaletteColours(data, w, h)[0]).toBe('navy')
  })

  it('reports a strong secondary colour', () => {
    const w = 100
    const h = 100
    const data = image(w, h, (x) => (x < 50 ? [20, 20, 20] : [245, 245, 245]))
    expect(dominantPaletteColours(data, w, h).sort()).toEqual(['black', 'white'])
  })

  it('ignores transparent pixels', () => {
    const data = image(50, 50, (x) => (x < 25 ? [200, 30, 40, 0] : [60, 110, 70]))
    expect(dominantPaletteColours(data, 50, 50)).toEqual(['green'])
  })
})
