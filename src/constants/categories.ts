/**
 * Top-level wardrobe sections shown as filters. From Phase 2 the full
 * category/subcategory tree lives in the `clothing_categories` table; these
 * slugs match the seeded parent categories so the UI and DB stay aligned.
 */
export const WARDROBE_SECTIONS = [
  { slug: 'all', label: 'All' },
  { slug: 'tops', label: 'Tops' },
  { slug: 'bottoms', label: 'Bottoms' },
  { slug: 'footwear', label: 'Footwear' },
  { slug: 'accessories', label: 'Accessories' },
  { slug: 'traditional', label: 'Traditional' },
  { slug: 'outerwear', label: 'Outerwear' },
] as const

export type WardrobeSectionSlug = (typeof WARDROBE_SECTIONS)[number]['slug']
