/** Garment words that stay plural for a single item ("a pair of jeans"). */
const PLURAL_SLUGS = new Set([
  'jeans', 'trousers', 'chinos', 'shorts', 'joggers', 'track-pants', 'formal-trousers', 'ethnic-trousers',
  'sneakers', 'running-shoes', 'formal-shoes', 'boots', 'sandals', 'slippers', 'traditional-footwear', 'sunglasses',
])

export function singularise(name: string, slug: string): string {
  if (PLURAL_SLUGS.has(slug)) return name
  if (/(ch|sh|x)es$/i.test(name)) return name.slice(0, -2)
  if (/s$/i.test(name) && !/ss$/i.test(name)) return name.slice(0, -1)
  return name
}

/**
 * Suggest a name from colour and type, e.g. "Navy shirt", "Black jeans".
 * Returns '' when there isn't enough to go on.
 */
export function suggestItemName(colourLabel: string | undefined, sub: { name: string; slug: string } | undefined): string {
  if (!sub || sub.slug.startsWith('other')) return ''
  const noun = singularise(sub.name, sub.slug)
  const lowerNoun = /^[A-Z]-/.test(noun) ? noun : noun.toLowerCase() // keep "T-shirt"
  if (!colourLabel) return noun
  return `${colourLabel} ${lowerNoun}`
}
