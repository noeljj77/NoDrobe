import { deflateSync, inflateSync } from 'fflate'
import type { CutoutMask } from './removeBackground'

/**
 * The garment's outline travels inside the uncut original's own file, after the picture (image
 * readers ignore what follows). So a saved piece can be touched up again from where the owner
 * left off, and the outline is uploaded, backed up and deleted together with the photo.
 *
 * Layout: picture | deflated outline | width u16 | height u16 | outline bytes u32 | "NDOUTLN1"
 * Turned by the owner: picture | deflated outline | width u16 | height u16 | outline bytes u32 | turn f32 | "NDOUTLN2"
 */
const MAGIC = 'NDOUTLN1'
const MAGIC_TURNED = 'NDOUTLN2'
const FOOTER = 16
const FOOTER_TURNED = 20

export function withOutline(photo: Blob, outline: CutoutMask): Blob {
  const packed = deflateSync(outline.data)
  const turned = !!outline.turn
  const magic = turned ? MAGIC_TURNED : MAGIC
  const footer = new DataView(new ArrayBuffer(turned ? FOOTER_TURNED : FOOTER))
  footer.setUint16(0, outline.width)
  footer.setUint16(2, outline.height)
  footer.setUint32(4, packed.length)
  if (turned) footer.setFloat32(8, outline.turn!)
  const at = footer.byteLength - magic.length
  for (let i = 0; i < magic.length; i++) footer.setUint8(at + i, magic.charCodeAt(i))
  return new Blob([photo, packed as Uint8Array<ArrayBuffer>, footer.buffer as ArrayBuffer], { type: photo.type })
}

/** The picture alone, and the outline if the file carries one. */
export async function splitOutline(file: Blob): Promise<{ photo: Blob; outline: CutoutMask | null }> {
  const none = { photo: file, outline: null }
  if (file.size <= FOOTER) return none
  const tail = new Uint8Array(await file.slice(file.size - MAGIC.length).arrayBuffer())
  const magic = String.fromCharCode(...tail)
  const size = magic === MAGIC_TURNED ? FOOTER_TURNED : magic === MAGIC ? FOOTER : 0
  if (!size || file.size <= size) return none
  const footer = new DataView(await file.slice(file.size - size).arrayBuffer())
  const width = footer.getUint16(0)
  const height = footer.getUint16(2)
  const turn = size === FOOTER_TURNED ? footer.getFloat32(8) : 0
  const start = file.size - size - footer.getUint32(4)
  if (start <= 0) return none
  const photo = file.slice(0, start, file.type)
  try {
    const data = inflateSync(new Uint8Array(await file.slice(start, file.size - size).arrayBuffer()))
    if (data.length !== width * height) return { photo, outline: null }
    return { photo, outline: turn && Number.isFinite(turn) ? { data, width, height, turn } : { data, width, height } }
  } catch {
    return { photo, outline: null }
  }
}
