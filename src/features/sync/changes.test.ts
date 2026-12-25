import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutboxChange } from '@/services/offline/outbox'
import { allWorn, logWornToday, setLaundry, showWearRemoved } from './changes'

const queued: OutboxChange[] = []
vi.mock('@/services/offline/outbox', () => ({ enqueue: (c: OutboxChange) => Promise.resolve(void queued.push(c)) }))
vi.mock('./engine', () => ({ requestSync: () => {} }))

const TODAY = '2026-12-14'
let qc: QueryClient
const piece = (id: string, over = {}) => ({ id, name: id, laundry_status: 'clean', wear_count: 2, last_worn_on: '2026-12-01', ...over })
const list = () => qc.getQueryData<ReturnType<typeof piece>[]>(['clothing', 'list'])!

beforeEach(() => {
  queued.length = 0
  qc = new QueryClient()
})

describe('a wear taken out in the Calendar', () => {
  it('is forgotten everywhere, so logging it again can be undone', async () => {
    // Opened earlier, so it has its own copy
    qc.setQueryData(['clothing', 'list'], [piece('tee', { last_worn_on: TODAY, wear_count: 3 })])
    qc.setQueryData(['clothing', 'detail', 'tee'], piece('tee', { last_worn_on: TODAY, wear_count: 3 }))
    qc.setQueryData(['calendar', 'wear', '2026-12-01', '2026-12-31'], [
      { clothing_item_id: 'tee', outfit_id: 'o1', worn_on: '2026-12-01' },
      { clothing_item_id: 'tee', outfit_id: 'o1', worn_on: TODAY },
    ])
    expect(allWorn(qc, ['tee'], TODAY)).toBe(true)
    showWearRemoved(qc, ['tee'], TODAY)
    expect(allWorn(qc, ['tee'], TODAY)).toBe(false)
    expect(list()[0]).toMatchObject({ last_worn_on: '2026-12-01', wear_count: 2 })

    const undo = await logWornToday(qc, { kind: 'wear-outfit', outfitId: 'o1', wornOn: TODAY, setStatus: 'worn', label: 'Office' } as Parameters<typeof logWornToday>[1], ['tee'])
    await undo()
    expect(queued.find((c) => c.kind === 'unwear')).toMatchObject({ itemIds: ['tee'] })
  })

  it('goes by the newer copy of a piece', () => {
    qc.setQueryData(['clothing', 'detail', 'tee'], piece('tee', { last_worn_on: TODAY }), { updatedAt: 1000 })
    qc.setQueryData(['clothing', 'list'], [piece('tee')], { updatedAt: 2000 })
    expect(allWorn(qc, ['tee'], TODAY)).toBe(false)
  })
})

describe('undoing a quick change', () => {
  it('takes back what it logged, and leaves what was already worn today', async () => {
    const start = [piece('tee'), piece('jeans', { last_worn_on: TODAY, laundry_status: 'worn', wear_count: 5 })]
    qc.setQueryData(['clothing', 'list'], start)
    qc.setQueryData(['calendar', 'wear', '2026-12-01', '2026-12-31'], [{ clothing_item_id: 'jeans', outfit_id: null, worn_on: TODAY }])

    const undo = await logWornToday(qc, { kind: 'wear-outfit', outfitId: 'o1', wornOn: TODAY, setStatus: 'worn', label: 'Office' } as Parameters<typeof logWornToday>[1], ['tee', 'jeans'])
    expect(list()[0]).toMatchObject({ laundry_status: 'worn', wear_count: 3, last_worn_on: TODAY })
    expect(list()[1]).toMatchObject({ wear_count: 5 })

    await undo()
    expect(list()).toEqual(start)
    expect(queued.find((c) => c.kind === 'unwear')).toMatchObject({ itemIds: ['tee'], wornOn: TODAY })
    expect(qc.getQueryData(['calendar', 'wear', '2026-12-01', '2026-12-31'])).toEqual([{ clothing_item_id: 'jeans', outfit_id: null, worn_on: TODAY }])
  })

  it('puts each piece back to its own laundry status', async () => {
    qc.setQueryData(['clothing', 'list'], [piece('tee', { laundry_status: 'worn' }), piece('jeans', { laundry_status: 'in_laundry' }), piece('shoes')])
    const undo = await setLaundry(qc, ['tee', 'jeans', 'shoes'], 'clean')
    expect(list().map((i) => i.laundry_status)).toEqual(['clean', 'clean', 'clean'])
    expect(queued).toHaveLength(2) // the shoes were clean already
    await undo()
    expect(list().map((i) => i.laundry_status)).toEqual(['worn', 'in_laundry', 'clean'])
  })
})
