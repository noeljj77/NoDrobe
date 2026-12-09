/**
 * Weather is chosen manually for now. The engine only needs a condition, so a
 * real forecast can be added later by implementing WeatherSource (no API key
 * is required today).
 */
export type WeatherCondition = 'hot' | 'warm' | 'mild' | 'cold' | 'rainy'

export const WEATHER_OPTIONS: readonly { value: WeatherCondition; label: string }[] = [
  { value: 'hot', label: 'Hot' },
  { value: 'warm', label: 'Warm' },
  { value: 'mild', label: 'Mild' },
  { value: 'cold', label: 'Cold' },
  { value: 'rainy', label: 'Rainy' },
]

export interface WeatherSource {
  /** Current condition, or null if unknown. */
  current(): Promise<WeatherCondition | null>
}

/** The default source: whatever the user picked. */
export const manualWeather = (condition: WeatherCondition | null): WeatherSource => ({ current: async () => condition })
