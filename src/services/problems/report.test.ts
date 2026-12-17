import { beforeEach, describe, expect, it, vi } from 'vitest'

const insert = vi.fn(async (..._args: unknown[]) => ({ error: null as unknown }))
vi.mock('@/services/supabase/client', () => ({
  supabaseConfig: { ok: true },
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    from: () => ({ insert }),
  }),
}))

const { describeProblem, flushProblems, reportProblem, resetProblemReporting, scrub } = await import('./report')

beforeEach(() => {
  localStorage.clear()
  insert.mockClear()
  resetProblemReporting()
})

describe('problem reports', () => {
  it('leave out links’ tokens, emails and long secrets', () => {
    expect(scrub('GET https://x.supabase.co/storage/v1/object/sign/a/b.webp?token=abc.def failed')).toBe('GET https://x.supabase.co/storage/v1/object/sign/a/b.webp failed')
    expect(scrub('for someone@example.com')).toBe('for [email]')
    expect(scrub('jwt eyJhbGciOi.eyJzdWIi.c2lnbmF0dXJl here')).toBe('jwt [token] here')
  })

  it('describe an error with where it happened and the facts given', () => {
    const r = describeProblem('upload', new Error('Upload failed (500)'), { loaded: 0.59 })
    expect(r.area).toBe('upload')
    expect(r.message).toBe('Upload failed (500)')
    expect(r.detail).toContain('"loaded":0.59')
  })

  it('send each problem once, and keep them while offline', async () => {
    reportProblem('upload', new Error('stalled'))
    reportProblem('upload', new Error('stalled'))
    await flushProblems()
    expect(insert).toHaveBeenCalledTimes(1)
    expect((insert.mock.calls[0]![0] as unknown[]).length).toBe(1)
    expect(localStorage.getItem('nodrobe.problems')).toBeNull()

    insert.mockResolvedValueOnce({ error: new Error('offline') })
    reportProblem('photo', new Error('did not load'))
    await flushProblems()
    expect(JSON.parse(localStorage.getItem('nodrobe.problems')!)).toHaveLength(1)
    await flushProblems()
    expect(localStorage.getItem('nodrobe.problems')).toBeNull()
  })

  it('ignore cancelled work', async () => {
    reportProblem('upload', new DOMException('cancelled', 'AbortError'))
    await flushProblems()
    expect(insert).not.toHaveBeenCalled()
  })
})
