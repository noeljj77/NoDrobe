import { describe, expect, it } from 'vitest'
import { fitWithin, portraitArea } from './processPhoto'

describe('fitWithin', () => {
  it('scales the long edge down to the limit, keeping aspect ratio', () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 })
  })
  it('never upscales small images', () => {
    expect(fitWithin(800, 1000, 1600)).toEqual({ width: 800, height: 1000 })
  })
  it('never returns zero', () => {
    expect(fitWithin(10000, 1, 100)).toEqual({ width: 100, height: 1 })
  })
})

describe('portraitArea', () => {
  it('takes the middle of a photo at 3:4', () => {
    expect(portraitArea(3024, 4032)).toEqual({ x: 0, y: 0, width: 3024, height: 4032 })
    expect(portraitArea(4032, 3024)).toEqual({ x: 882, y: 0, width: 2268, height: 3024 })
    expect(portraitArea(1000, 2000)).toEqual({ x: 0, y: 334, width: 1000, height: 1333 })
  })
})
