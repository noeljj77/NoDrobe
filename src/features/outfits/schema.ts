import { z } from 'zod'
import type { Outfit } from './types'

export const MAX_TAGS = 12
export const MAX_TAG_LENGTH = 24

export const outfitFormSchema = z.object({
  name: z.string().trim().min(1, 'Give this outfit a name').max(80, 'Use 80 characters or fewer'),
  occasion: z.string(),
  style: z.string(),
  tags: z
    .array(z.string().trim().min(1).max(MAX_TAG_LENGTH, `Tags can be up to ${MAX_TAG_LENGTH} characters`))
    .max(MAX_TAGS, `Use up to ${MAX_TAGS} tags`),
  rating: z.number().int().min(0).max(5),
  is_favourite: z.boolean(),
  description: z.string().trim().max(1000, 'Use 1000 characters or fewer'),
})

export type OutfitFormValues = z.infer<typeof outfitFormSchema>

export const EMPTY_OUTFIT_FORM: OutfitFormValues = {
  name: '',
  occasion: '',
  style: '',
  tags: [],
  rating: 0,
  is_favourite: false,
  description: '',
}

export function outfitToFormValues(o: Outfit): OutfitFormValues {
  return {
    name: o.name,
    occasion: o.occasion ?? '',
    style: o.style ?? '',
    tags: o.tags,
    rating: o.rating ?? 0,
    is_favourite: o.is_favourite,
    description: o.description ?? '',
  }
}

/** Split typed tags on commas, trim, drop empties and case-insensitive duplicates. Nothing is cut: a tag that's too long is pointed out instead. */
export function parseTags(input: string, existing: readonly string[] = []): string[] {
  const out = [...existing]
  for (const raw of input.split(',')) {
    const tag = raw.trim().replace(/\s+/g, ' ')
    if (tag && !out.some((t) => t.toLowerCase() === tag.toLowerCase())) out.push(tag)
  }
  return out.slice(0, MAX_TAGS)
}
