import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProcessedPhoto } from '@/services/image/processPhoto'
import type { ClothingItem } from './types'

const server = vi.hoisted(() => ({
  update: null as null | (() => { data: unknown; error: unknown }),
  row: null as Record<string, unknown> | null,
  readFails: false,
  patch: {} as Record<string, unknown>,
  removed: [] as string[],
}))
vi.mock('@/services/storage/upload', () => ({
  uploadFiles: vi.fn(async () => {}),
  removePhotos: vi.fn(async (paths: (string | null)[]) => void server.removed.push(...paths.filter((p): p is string => !!p))),
}))
vi.mock('@/services/supabase/client', () => ({
  getSupabase: () => ({
    from: () => ({
      update: (patch: Record<string, unknown>) => ((server.patch = patch), { eq: () => ({ select: () => ({ single: async () => server.update!() }) }) }),
      select: () => ({ eq: () => ({ maybeSingle: async () => (server.readFails ? { data: null, error: { message: 'Load failed' } } : { data: server.row, error: null }) }) }),
    }),
  }),
}))
import { saveClothingItemEdits } from './api'

const item = { id: 'i1', user_id: 'u1', image_path: 'old.webp', thumbnail_path: 'old-thumb.webp' } as unknown as ClothingItem
const blob = new Blob(['x'], { type: 'image/webp' })
const save = () => saveClothingItemEdits({ item, values: {} as never, photo: { full: blob, thumb: blob } as unknown as ProcessedPhoto })
const lost = { data: null, error: { message: 'TypeError: Load failed' } }

beforeEach(() => Object.assign(server, { row: null, readFails: false, patch: {}, removed: [] }))

describe('saving a new photo of a piece', () => {
  it('removes the new photo when the server refuses the change', async () => {
    server.update = () => ({ data: null, error: { message: 'value too long', code: '22001' } })
    await expect(save()).rejects.toThrow('value too long')
    expect(server.removed).toEqual([server.patch.image_path, server.patch.thumbnail_path])
  })

  it('counts as saved when only the reply was lost, and removes the old photo', async () => {
    server.update = () => ((server.row = { ...item, ...server.patch }), lost)
    expect((await save()).image_path).toBe(server.patch.image_path)
    expect(server.removed).toEqual(['old.webp', 'old-thumb.webp'])
  })

  it('deletes nothing while it is unclear whether the change arrived', async () => {
    server.update = () => lost
    server.readFails = true
    await expect(save()).rejects.toThrow()
    server.readFails = false
    server.row = { ...item }
    await expect(save()).rejects.toThrow()
    expect(server.removed).toEqual([])
  })
})
