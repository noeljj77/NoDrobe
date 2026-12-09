import { OCCASIONS, STYLES } from '@/features/clothing/options'
import { PALETTE } from '@/services/colour/palette'
import { HARMONIES } from '@/services/recommendation/colour'
import type { DiscoverMode, Preferences, TargetHarmony } from '@/services/recommendation/engine'
import { WEATHER_OPTIONS, type WeatherCondition } from '@/services/recommendation/weather'

export const MODES: readonly { value: DiscoverMode; label: string; hint: string }[] = [
  { value: 'random', label: 'Surprise me', hint: 'Any combination that works' },
  { value: 'occasion', label: 'Occasion', hint: 'Dressed right for where you are going' },
  { value: 'colour', label: 'Colour', hint: 'Built on colours that go together' },
  { value: 'style', label: 'Style', hint: 'A consistent look' },
  { value: 'weather', label: 'Weather', hint: 'Pieces that suit the day' },
]

/** What the user picked on Discover; lives in the URL so it survives Back and can be linked to. */
export interface DiscoverChoice {
  mode: DiscoverMode
  occasion: string
  style: string
  weather: WeatherCondition | ''
  harmony: TargetHarmony | ''
  colour: string
}

export const DEFAULT_CHOICE: DiscoverChoice = { mode: 'random', occasion: 'casual', style: 'casual', weather: 'warm', harmony: '', colour: '' }

const oneOf = <T extends string>(value: string | null, allowed: readonly { value: T }[]): T | undefined =>
  allowed.find((o) => o.value === value)?.value

export function choiceFromParams(params: URLSearchParams): DiscoverChoice {
  return {
    mode: oneOf(params.get('mode'), MODES) ?? DEFAULT_CHOICE.mode,
    occasion: oneOf(params.get('occasion'), OCCASIONS) ?? DEFAULT_CHOICE.occasion,
    style: oneOf(params.get('style'), STYLES) ?? DEFAULT_CHOICE.style,
    weather: oneOf(params.get('weather'), WEATHER_OPTIONS) ?? DEFAULT_CHOICE.weather,
    harmony: oneOf(params.get('harmony'), HARMONIES) ?? '',
    colour: oneOf(params.get('colour'), PALETTE.map((c) => ({ value: c.name }))) ?? '',
  }
}

/** Only the parameters that matter for the mode are written. */
export function choiceToParams(choice: DiscoverChoice): URLSearchParams {
  const p = new URLSearchParams()
  if (choice.mode === 'random') return p
  p.set('mode', choice.mode)
  if (choice.mode === 'occasion') p.set('occasion', choice.occasion)
  if (choice.mode === 'style') p.set('style', choice.style)
  if (choice.mode === 'weather' && choice.weather) p.set('weather', choice.weather)
  if (choice.mode === 'colour') {
    if (choice.harmony) p.set('harmony', choice.harmony)
    if (choice.colour) p.set('colour', choice.colour)
  }
  return p
}

export interface DiscoverOptions {
  accessories: boolean
  allowPartial: boolean
  ignoreHistory: boolean
}

export const DEFAULT_OPTIONS: DiscoverOptions = { accessories: true, allowPartial: false, ignoreHistory: false }

export function toPreferences(choice: DiscoverChoice, options: DiscoverOptions): Preferences {
  return {
    occasion: choice.mode === 'occasion' ? choice.occasion : null,
    style: choice.mode === 'style' ? choice.style : null,
    weather: choice.mode === 'weather' && choice.weather ? choice.weather : null,
    harmony: choice.mode === 'colour' && choice.harmony ? choice.harmony : null,
    colour: choice.mode === 'colour' && choice.colour ? choice.colour : null,
    ...options,
  }
}

/** Same number for the whole day, so "Today's outfit" stays put until tomorrow. */
export function seedForDay(dateKey: string): number {
  let h = 2166136261
  for (const ch of dateKey) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}
