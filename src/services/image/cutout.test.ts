import { describe, expect, it } from 'vitest'
import { cutoutFailureMessage, isUsableMask, maskCoverage, stubSegment } from './cutout'
import { chosenPhoto, toPhotoChoice } from '@/features/clothing/usePhotoStep'
import { itemPhotoPaths } from '@/services/storage/paths'
import { itemPhotoFiles } from '@/features/clothing/api'
import type { ProcessedPhoto } from './processPhoto'

const mask = (inside: number, total = 100) => Uint8Array.from({ length: total }, (_, i) => (i < inside ? 255 : 0))

describe('masks', () => {
  it('measures how much of the photo is garment', () => {
    expect(maskCoverage(mask(25))).toBe(0.25)
    expect(maskCoverage(Uint8Array.from([127, 128, 0, 255]))).toBe(0.5)
    expect(maskCoverage(new Uint8Array())).toBe(0)
  })

  it('keeps the original when the model found nothing, or everything', () => {
    expect(isUsableMask(mask(1))).toBe(false)
    expect(isUsableMask(mask(99))).toBe(false)
    expect(isUsableMask(mask(3))).toBe(true)
    expect(isUsableMask(mask(60))).toBe(true)
  })

  it('stub segmentation marks what differs from the backdrop', () => {
    // 2 × 1 image: backdrop pixel, then a navy pixel.
    const rgba = Uint8Array.from([244, 241, 234, 255, 30, 40, 90, 255])
    expect([...stubSegment(rgba, 2, 1)]).toEqual([0, 255])
  })

  it('explains every failure calmly and says the original is kept', () => {
    for (const reason of ['offline', 'unavailable', 'too-slow', 'no-garment'] as const) {
      expect(cutoutFailureMessage(reason)).toMatch(/^Kept your original photo\./)
    }
  })
})

const photo = (name: string): ProcessedPhoto => ({
  full: new Blob([name], { type: 'image/webp' }),
  thumb: new Blob([`${name}-thumb`], { type: 'image/webp' }),
  width: 1600,
  height: 2000,
  colours: ['navy'],
})

describe('photo choice', () => {
  it('saves the cut-out with its original, or the plain photo', () => {
    const plain = photo('plain')
    const cutout = photo('cutout')
    expect(chosenPhoto({ plain, cutout, useCutout: true })).toEqual({ ...cutout, original: plain.full })
    expect(chosenPhoto({ plain, cutout, useCutout: false })).toBe(plain)
    // Still working on the cut-out: the plain photo is what would be saved.
    expect(chosenPhoto({ plain, cutout: null, useCutout: true })).toBe(plain)
    expect(chosenPhoto(null)).toBeNull()
  })

  it('reads drafts saved before background removal existed', () => {
    const plain = photo('old')
    expect(toPhotoChoice(plain)).toEqual({ plain, cutout: null, useCutout: false })
    expect(toPhotoChoice({ plain, cutout: null, useCutout: true }).useCutout).toBe(false)
  })
})

describe('photo files', () => {
  it('names front, back and original files in the item folder', () => {
    const front = itemPhotoPaths('u1', 'i1', { full: 'image/webp', thumb: 'image/webp', original: 'image/jpeg' })
    expect(front.full).toMatch(/^u1\/items\/i1\/[0-9a-f]{8}\.webp$/)
    expect(front.thumb).toMatch(/^u1\/items\/i1\/[0-9a-f]{8}-thumb\.webp$/)
    expect(front.original).toMatch(/^u1\/items\/i1\/[0-9a-f]{8}-original\.jpg$/)

    const back = itemPhotoPaths('u1', 'i1', { full: 'image/jpeg', thumb: 'image/jpeg' }, 'back')
    expect(back.full).toMatch(/-back\.jpg$/)
    expect(back.thumb).toMatch(/-back-thumb\.jpg$/)
    expect(back.original).toBeNull()
  })

  it('lists every stored file of an item, per side', () => {
    const item = {
      image_path: 'f',
      thumbnail_path: 'ft',
      original_image_path: 'fo',
      back_image_path: 'b',
      back_thumbnail_path: 'bt',
      back_original_image_path: null,
    }
    expect(itemPhotoFiles(item)).toEqual(['f', 'ft', 'fo', 'b', 'bt', null])
    expect(itemPhotoFiles(item, 'back')).toEqual(['b', 'bt', null])
  })
})
