/** Shorten to `max` characters without cutting an emoji in half (half an emoji can't be saved). */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text
  let out = ''
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    if (out.length + segment.length > max) break
    out += segment
  }
  return out
}
