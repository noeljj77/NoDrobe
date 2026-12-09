export const PHOTO_BUCKET = 'wardrobe'

const extensionFor = (type: string) => (type === 'image/webp' ? 'webp' : type === 'image/png' ? 'png' : 'jpg')

/**
 * Object paths for a photo and its thumbnail. The first folder is always the
 * owner's user id (required by the storage policies). Each upload gets a fresh
 * file name, so photos can be cached forever and replacing one never serves stale bytes.
 */
export function photoPaths(userId: string, folder: 'items' | 'wishlist', id: string, fullType: string, thumbType: string) {
  const version = crypto.randomUUID().slice(0, 8)
  return {
    full: `${userId}/${folder}/${id}/${version}.${extensionFor(fullType)}`,
    thumb: `${userId}/${folder}/${id}/${version}-thumb.${extensionFor(thumbType)}`,
  }
}

/**
 * A clothing photo's files under `{userId}/items/{itemId}/`: the detail image, its
 * thumbnail and, for a cut-out, the uncut original. The back photo's names say "back".
 */
export function itemPhotoPaths(
  userId: string,
  itemId: string,
  types: { full: string; thumb: string; original?: string },
  side: 'front' | 'back' = 'front',
) {
  const version = crypto.randomUUID().slice(0, 8)
  const base = `${userId}/items/${itemId}/${version}${side === 'back' ? '-back' : ''}`
  return {
    full: `${base}.${extensionFor(types.full)}`,
    thumb: `${base}-thumb.${extensionFor(types.thumb)}`,
    original: types.original ? `${base}-original.${extensionFor(types.original)}` : null,
  }
}
