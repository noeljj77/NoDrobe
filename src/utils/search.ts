/**
 * Forgiving word search for names, brands and tags. Every word typed has to
 * begin a word of the text, so "shirt" finds shirts but not sweatshirts, and
 * "tshirt", "t shirt", "t-shirt" and "tee" all mean the same thing.
 */

/** Words people use for the same thing. Also matches what's still being typed ("trous…" does, through the text itself). */
const SAME: readonly (readonly string[])[] = [
  ['tshirt', 'tee'],
  ['grey', 'gray'],
  ['trousers', 'pants'],
  ['sweater', 'jumper', 'pullover', 'knitwear'],
  ['burgundy', 'wine'],
  ['sneakers', 'trainers'],
  ['shoes', 'footwear'],
  ['sunglasses', 'shades'],
  ['mundu', 'dhoti'],
  ['beige', 'tan'],
  ['khaki', 'khakhi'],
  ['turquoise', 'aqua'],
  ['lavender', 'lilac'],
]

export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

const words = (s: string): string[] =>
  normaliseText(s)
    .replace(/['’\u200c\u200d]/g, '') // Levi's = levis; joiners inside Hindi words
    .replace(/\bt[\s-](s(?:h(?:i(?:r(?:ts?)?)?)?)?)\b/g, 't$1') // t-shirt, t shirt, and half-typed "t-sh"
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)

const singular = (w: string) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)

/** Other words for the same thing (whole words only, so "tan" never finds a tank top). */
const synonyms = (word: string) => SAME.filter((group) => group.some((g) => singular(g) === singular(word))).flatMap((group) => group.map(singular))

/** Does every word of `query` appear in the text? An empty query matches anything. */
export function matchesWords(query: string, text: readonly (string | null | undefined)[]): boolean {
  const wanted = words(query)
  if (wanted.length === 0) return true
  const have = words(text.filter(Boolean).join(' '))
  return wanted.every((w) => {
    const same = [singular(w), ...synonyms(w)]
    return have.some((h) => h.startsWith(w) || same.includes(singular(h)))
  })
}
