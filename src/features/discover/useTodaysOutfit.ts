import { useEffect, useMemo, useState } from 'react'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { comboKey, evaluate, recommend, type Recommendation } from '@/services/recommendation/engine'
import { newSeed } from '@/services/recommendation/random'
import { useDiscoverData } from './hooks'
import { seedForDay } from './params'

const KEY = 'nodrobe.today'

interface Stored {
  date: string
  ids: string[]
}

function readStored(): Stored | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null
  } catch {
    return null
  }
}

/**
 * One suggestion per day. It is pinned for the day (wearing it, or other
 * suggestions, don't change it) unless one of its pieces goes into the laundry
 * or is deleted, or the owner asks for another.
 */
export function useTodaysOutfit(): { rec: Recommendation | null; message: string | null; isPending: boolean; another: () => void } {
  const data = useDiscoverData()
  const today = toDateKey(new Date())
  /** Asked for while this screen is open; null until then. */
  const [picked, setPicked] = useState<Stored | null>(null)
  const [seen, setSeen] = useState<string[]>([])

  const result = useMemo(() => {
    if (data.isPending || data.candidates.length === 0) return null
    const input = { candidates: data.candidates, prefs: {}, history: data.history, today, seed: seedForDay(today) }
    const stored = picked ?? readStored()
    if (stored?.date === today) {
      const byId = new Map(data.candidates.map((c) => [c.item.id, c]))
      const pieces = stored.ids.map((id) => byId.get(id))
      if (pieces.every((p) => p && p.item.laundry_status !== 'in_laundry')) {
        const rec = evaluate(pieces.map((p) => p!), input)
        if (rec) return { rec, message: null }
      }
    }
    // Today's pick ignores the suggestion log so it doesn't change after it is logged.
    const r = recommend({ ...input, history: { ...data.history, generated: new Set() } })
    return r.ok ? { rec: r.recommendation, message: null } : { rec: null, message: r.message }
  }, [data.isPending, data.candidates, data.history, today, picked])

  useEffect(() => {
    if (!result?.rec) return
    try {
      localStorage.setItem(KEY, JSON.stringify({ date: today, ids: result.rec.pieces.map((p) => p.item.id) } satisfies Stored))
    } catch {
      /* not pinned; recomputed next time */
    }
  }, [result, today])

  const another = () => {
    const shown = result?.rec ? [...seen, comboKey(result.rec.pieces.map((p) => p.item.id))] : seen
    const r = recommend({ candidates: data.candidates, prefs: {}, history: data.history, today, seed: newSeed(), exclude: new Set(shown) })
    if (!r.ok) return
    setSeen(shown)
    setPicked({ date: today, ids: r.recommendation.pieces.map((p) => p.item.id) })
  }

  return { rec: result?.rec ?? null, message: result?.message ?? null, isPending: data.isPending, another }
}
