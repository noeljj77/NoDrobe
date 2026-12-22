import { describe, expect, it, vi } from 'vitest'
import { allRows } from './allRows'

const table = (n: number) => {
  const rows = Array.from({ length: n }, (_, i) => i)
  return vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }))
}

describe('reading every row', () => {
  it.each([
    [0, 1],
    [999, 1],
    [1000, 2],
    [2500, 3],
  ])('%i rows take %i requests', async (n, requests) => {
    const query = table(n)
    expect(await allRows(query, 'x')).toEqual(Array.from({ length: n }, (_, i) => i))
    expect(query).toHaveBeenCalledTimes(requests)
  })

  it('says what failed', async () => {
    await expect(allRows(async () => ({ data: null, error: { message: 'no' } }), "Couldn't load")).rejects.toThrow("Couldn't load: no")
  })
})
