import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OutboxChange } from '@/services/offline/outbox'
import { logWornToday, setLaundry } from './changes'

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
