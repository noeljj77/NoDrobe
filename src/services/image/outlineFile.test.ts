import { describe, expect, it } from 'vitest'
import { splitOutline, withOutline } from './outlineFile'

const bytes = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())]
const picture = new Blob([new Uint8Array(40).map((_, i) => i)], { type: 'image/jpeg' })
const outline = { data: new Uint8Array(12).map((_, i) => i * 20), width: 4, height: 3 }

describe('an outline kept inside the original photo', () => {
  it('comes back exactly, with the picture untouched', async () => {
    const file = withOutline(picture, outline)
    expect(file.type).toBe('image/jpeg')
    expect((await bytes(file)).slice(0, 40)).toEqual(await bytes(picture))
    const back = await splitOutline(file)
    expect(back.outline).toEqual(outline)
    expect(await bytes(back.photo)).toEqual(await bytes(picture))
    expect(back.photo.type).toBe('image/jpeg')
  })

  it('is simply absent from older photos', async () => {
    expect(await splitOutline(picture)).toEqual({ photo: picture, outline: null })
    expect((await splitOutline(new Blob(['x']))).outline).toBeNull()
  })

  it('keeps how far the owner turned the cut-out', async () => {
    const turned = { ...outline, turn: -7.5 }
    const file = withOutline(picture, turned)
    const back = await splitOutline(file)
    expect(back.outline).toEqual(turned)
    expect(await bytes(back.photo)).toEqual(await bytes(picture))
    // Not turned: the original layout, readable by the app as it was
    expect((await bytes(withOutline(picture, { ...outline, turn: 0 }))).slice(-8)).toEqual([...'NDOUTLN1'].map((c) => c.charCodeAt(0)))
  })

  it('is ignored when damaged, keeping the picture', async () => {
    const file = await bytes(withOutline(picture, outline))
    file[file.length - 13] = 9 // wrong height
    const back = await splitOutline(new Blob([new Uint8Array(file)]))
    expect(back.outline).toBeNull()
    expect(await bytes(back.photo)).toEqual(await bytes(picture))
  })
})
