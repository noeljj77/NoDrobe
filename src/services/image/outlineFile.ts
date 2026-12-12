import { deflateSync, inflateSync } from 'fflate'
import type { CutoutMask } from './removeBackground'

/**
 * The garment's outline travels inside the uncut original's own file, after the picture (image
 * readers ignore what follows). So a saved piece can be touched up again from where the owner
 * left off, and the outline is uploaded, backed up and deleted together with the photo.
 *
 * Layout: picture | deflated outline | width u16 | height u16 | outline bytes u32 | "NDOUTLN1"
 */
const MAGIC = 'NDOUTLN1'
const FOOTER = 16

export function withOutline(photo: Blob, outline: CutoutMask): Blob {
  const packed = deflateSync(outline.data)
  const footer = new DataView(new ArrayBuffer(FOOTER))
  footer.setUint16(0, outline.width)
  footer.setUint16(2, outline.height)
  footer.setUint32(4, packed.length)
  for (let i = 0; i < MAGIC.length; i++) footer.setUint8(8 + i, MAGIC.charCodeAt(i))
  return new Blob([photo, packed as Uint8Array<ArrayBuffer>, footer.buffer as ArrayBuffer], { type: photo.type })
}

/** The picture alone, and the outline if the file carries one. */
export async function splitOutline(file: Blob): Promise<{ photo: Blob; outline: CutoutMask | null }> {
  const none = { photo: file, outline: null }
  if (file.size <= FOOTER) return none
  const footer = new DataView(await file.slice(file.size - FOOTER).arrayBuffer())
  for (let i = 0; i < MAGIC.length; i++) if (footer.getUint8(8 + i) !== MAGIC.charCodeAt(i)) return none
  const width = footer.getUint16(0)
  const height = footer.getUint16(2)
  const start = file.size - FOOTER - footer.getUint32(4)
  if (start <= 0) return none
  const photo = file.slice(0, start, file.type)
  try {
    const data = inflateSync(new Uint8Array(await file.slice(start, file.size - FOOTER).arrayBuffer()))
    return { photo, outline: data.length === width * height ? { data, width, height } : null }
  } catch {
    return { photo, outline: null }
  }
}
