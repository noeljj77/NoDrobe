import { describe, expect, it } from 'vitest'
import { fitWithin } from './processPhoto'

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
