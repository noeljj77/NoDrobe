export const PHOTO_BUCKET = 'wardrobe'

const extensionFor = (type: string) => (type === 'image/webp' ? 'webp' : type === 'image/png' ? 'png' : 'jpg')

/**
 * Object paths for an item's photos. The first folder is always the owner's
 * user id (required by the storage policies). Each upload gets a fresh file
 * name, so photos can be cached forever and replacing one never serves stale bytes.
 */
export function itemPhotoPaths(userId: string, itemId: string, fullType: string, thumbType: string) {
  const version = crypto.randomUUID().slice(0, 8)
  return {
    full: `${userId}/items/${itemId}/${version}.${extensionFor(fullType)}`,
    thumb: `${userId}/items/${itemId}/${version}-thumb.${extensionFor(thumbType)}`,
  }
}
