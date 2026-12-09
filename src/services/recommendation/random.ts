/** Small, fast, seedable PRNG (mulberry32). Same seed → same sequence, so recommendations are testable. */
export type Rng = () => number

export function createRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A fresh seed for "regenerate". */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31)

/** Pick one entry, with probability proportional to its weight. */
export function pickWeighted<T>(rng: Rng, entries: readonly T[], weight: (t: T) => number): T | undefined {
  if (entries.length === 0) return undefined
  const weights = entries.map((e) => Math.max(0, weight(e)))
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return entries[Math.floor(rng() * entries.length)]
  let r = rng() * total
  for (let i = 0; i < entries.length; i++) {
    r -= weights[i]!
    if (r <= 0) return entries[i]
  }
  return entries[entries.length - 1]
}

/** Fisher–Yates shuffle (copy) with the given RNG. */
export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}
