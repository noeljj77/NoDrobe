import type { WeatherCondition } from '@/services/recommendation/weather'

/** The trip being packed for, kept on this phone (with what's been ticked off). */
export interface SavedTrip {
  userId: string
  from: string
  to: string
  occasion: string
  weather: WeatherCondition | ''
  /** Days given a different occasion from the rest. */
  dayOccasions: Record<string, string>
  seed: number
  rerolls: Record<string, number>
  packed: string[]
}

const KEY = 'nodrobe.trip'

export function loadTrip(userId: string): SavedTrip | null {
  try {
    const trip = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedTrip | null
    return trip && trip.userId === userId && typeof trip.from === 'string' ? trip : null
  } catch {
    return null
  }
}

export function storeTrip(trip: SavedTrip | null) {
  try {
    if (trip) localStorage.setItem(KEY, JSON.stringify(trip))
    else localStorage.removeItem(KEY)
  } catch {
    /* kept for this visit only */
  }
}
