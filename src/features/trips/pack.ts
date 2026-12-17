import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { EMPTY_HISTORY, comboKey, recommend, type Candidate, type History, type Recommendation } from '@/services/recommendation/engine'
import type { WeatherCondition } from '@/services/recommendation/weather'
import type { OutfitRole } from '@/features/outfits/types'

/**
 * Packing for a trip: an outfit for each day, built so the days share pieces (a few bottoms and
 * shoes, a top for most days), from clean clothes. Reuses the outfit engine; a day takes only
 * pieces already packed, or adds new tops, or anything, whichever is nearly as good with fewer
 * new pieces.
 */

export const MAX_TRIP_DAYS = 21
/** How much worse (on the engine's 0–100 score) an outfit may be to avoid packing another piece. */
const SHARE_TOLERANCE = 6

export interface TripDay {
  date: string
  occasion: string
}

export interface PlannedDay extends TripDay {
  outfit: Recommendation | null
  message: string | null
}

export interface PackedPiece {
  candidate: Candidate
  /** Days it's worn on. */
  days: number
}

export interface TripPlan {
  days: PlannedDay[]
  pieces: PackedPiece[]
}

/** Every date from `from` to `to`, inclusive (at most MAX_TRIP_DAYS). */
export function tripDates(from: string, to: string): string[] {
  const start = parseISO(from)
  const n = Math.min(MAX_TRIP_DAYS, differenceInCalendarDays(parseISO(to), start) + 1)
  return Array.from({ length: Math.max(0, n) }, (_, i) => format(addDays(start, i), 'yyyy-MM-dd'))
}

const ROLE_ORDER: readonly OutfitRole[] = ['outerwear', 'top', 'full_body', 'bottom', 'footwear', 'accessory', 'other']
const NEW_TOPS: ReadonlySet<OutfitRole> = new Set(['top', 'full_body'])
/** Most days one piece is worn on a trip: tops twice, bottoms three times; shoes and layers any. */
const MAX_WEARS: Partial<Record<OutfitRole, number>> = { top: 2, full_body: 2, bottom: 3 }

export function planTrip(input: {
  candidates: readonly Candidate[]
  days: readonly TripDay[]
  weather?: WeatherCondition | null
  seed: number
  /** Per-day extra seed (asking for "another" outfit on one day). */
  rerolls?: Readonly<Record<string, number>>
  history?: History
}): TripPlan {
  const clean = input.candidates.filter((c) => c.item.laundry_status !== 'in_laundry')
  const packed = new Map<string, Candidate>()
  const used = new Set<string>()
  const days: PlannedDay[] = []
  const wears = new Map<string, number>()
  const wearable = (c: Candidate) => (wears.get(c.item.id) ?? 0) < (MAX_WEARS[c.role] ?? Infinity)

  for (const [i, day] of input.days.entries()) {
    const seed = (input.seed + i * 7919) >>> 0
    const own = () => [...packed.values()].filter(wearable)
    const pick = (skip: ReadonlySet<string>) => {
      const base = {
        prefs: { occasion: day.occasion, weather: input.weather ?? null, accessories: false },
        history: input.history ?? EMPTY_HISTORY,
        today: day.date,
        seed,
        exclude: skip,
      }
      const attempt = (pool: readonly Candidate[]) => {
        const r = recommend({ ...base, candidates: pool })
        return r.ok && !skip.has(r.recommendation.key) ? r.recommendation : null
      }
      // Fewest new pieces first: only what's packed, then new tops too, then anything.
      const options = [
        attempt(own()),
        attempt([...own(), ...clean.filter((c) => NEW_TOPS.has(c.role) && !packed.has(c.item.id))]),
        attempt(clean.filter(wearable)),
      ]
      const best = Math.max(...options.map((o) => o?.score ?? -1))
      const chosen = options.find((o) => o && o.score >= best - SHARE_TOLERANCE)
      if (chosen) return { outfit: chosen, message: null }
      // Nothing new left: any outfit that works, even one already used.
      const r = recommend({ ...base, candidates: clean, exclude: new Set() })
      return r.ok ? { outfit: r.recommendation, message: null } : { outfit: null, message: r.message }
    }
    // "Another" for this day: skip the outfits it was given before.
    const skip = new Set(used)
    let result = pick(skip)
    for (let n = input.rerolls?.[day.date] ?? 0; n > 0 && result.outfit; n--) {
      skip.add(result.outfit.key)
      const next = pick(skip)
      if (!next.outfit || skip.has(next.outfit.key)) {
        // Every option has been shown: start again from the first.
        result = pick(new Set(used))
        break
      }
      result = next
    }
    if (result.outfit) {
      used.add(result.outfit.key)
      for (const p of result.outfit.pieces) {
        packed.set(p.item.id, p)
        wears.set(p.item.id, (wears.get(p.item.id) ?? 0) + 1)
      }
    }
    days.push({ ...day, ...result })
  }

  const counts = new Map<string, number>()
  for (const d of days) for (const p of d.outfit?.pieces ?? []) counts.set(p.item.id, (counts.get(p.item.id) ?? 0) + 1)
  const pieces = [...packed.values()]
    .map((candidate) => ({ candidate, days: counts.get(candidate.item.id) ?? 0 }))
    .filter((p) => p.days > 0)
    .sort((a, b) => ROLE_ORDER.indexOf(a.candidate.role) - ROLE_ORDER.indexOf(b.candidate.role) || b.days - a.days || a.candidate.item.name.localeCompare(b.candidate.item.name))
  return { days, pieces }
}

export { comboKey }
