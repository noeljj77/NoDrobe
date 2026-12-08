import { nearestPaletteColour } from './palette'

/**
 * Dominant colours of a photo, as palette names, most prominent first.
 * Classic colour quantisation (no AI): sample pixels from the centre of the
 * frame (where the garment usually is), bucket them, and merge buckets by
 * nearest palette colour.
 */
export function dominantPaletteColours(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  { centreFraction = 0.6, maxResults = 2 } = {},
): string[] {
  const x0 = Math.floor((width * (1 - centreFraction)) / 2)
  const y0 = Math.floor((height * (1 - centreFraction)) / 2)
  const x1 = width - x0
  const y1 = height - y0
  const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 4000)))

  const counts = new Map<string, number>()
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * width + x) * 4
      if (data[i + 3]! < 128) continue // transparent (background removed)
      const name = nearestPaletteColour([data[i]!, data[i + 1]!, data[i + 2]!])
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([, n], idx) => idx === 0 || n / total >= 0.18)
    .slice(0, maxResults)
    .map(([name]) => name)
}
