import { useCallback, useState } from 'react'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import { toast } from 'sonner'
import { processPhoto, type PixelCrop, type ProcessedPhoto } from '@/services/image/processPhoto'

/**
 * Pick → crop → process. Holds the chosen file while cropping, then the
 * processed photo and a local preview URL (revoked automatically).
 */
export function usePhotoStep() {
  const [file, setFile] = useState<File | null>(null)
  const [processing, setProcessing] = useState(false)
  const [photo, setPhoto] = useState<ProcessedPhoto | null>(null)
  const previewUrl = useObjectUrl(photo?.full)

  const confirmCrop = useCallback(
    async (crop: PixelCrop, rotation: number) => {
      if (!file) return null
      setProcessing(true)
      try {
        const result = await processPhoto(file, crop, rotation)
        setPhoto(result)
        setFile(null)
        return result
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "This photo couldn't be processed.")
        return null
      } finally {
        setProcessing(false)
      }
    },
    [file],
  )

  /** Use an existing photo as it is (no cropping), e.g. a wishlist photo. */
  const fromBlob = useCallback(async (blob: Blob) => {
    setProcessing(true)
    try {
      setPhoto(await processPhoto(blob, null))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "This photo couldn't be processed.")
    } finally {
      setProcessing(false)
    }
  }, [])

  return {
    fromBlob,
    /** File waiting to be cropped (show the cropper while set). */
    file,
    pick: setFile,
    cancelCrop: () => setFile(null),
    confirmCrop,
    processing,
    photo,
    previewUrl,
    clear: () => setPhoto(null),
    /** Put back a photo kept in a draft. */
    restore: setPhoto,
  }
}
