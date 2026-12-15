import { useState } from 'react'
import { Shirt } from 'lucide-react'
import { usePhotoUrl } from '@/services/storage/signedUrls'
import { cn } from '@/utils/cn'

interface ItemPhotoProps {
  path: string | null | undefined
  alt: string
  className?: string
  /** Eager-load above-the-fold photos (detail screen); grids stay lazy. */
  priority?: boolean
  /** Shown instead when `path` can't be loaded, e.g. the thumbnail while offline. */
  fallbackPath?: string | null
}

/** Links already shown since the app opened: the browser has them, so they appear at once instead of fading in again. */
const shown = new Set<string>()

/** A private wardrobe photo on its oat backing, with loading and missing states. */
export function ItemPhoto({ path, alt, className, priority, fallbackPath }: ItemPhotoProps) {
  const main = usePhotoUrl(path)
  const [failed, setFailed] = useState(false)
  const needFallback = !!fallbackPath && fallbackPath !== path && (main.isError || main.data === null || failed)
  const fallback = usePhotoUrl(needFallback ? fallbackPath : null)
  const url = needFallback ? fallback.data : main.data
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null)
  const ready = !!url && (loadedUrl === url || shown.has(url))

  const unavailable = needFallback ? fallback.isError || fallback.data === null : main.isError || main.data === null || failed
  const showPlaceholder = !path || unavailable

  return (
    <div className={cn('relative overflow-hidden bg-well', className)}>
      {showPlaceholder ? (
        <div
          className="absolute inset-0 flex items-center justify-center text-muted/60"
          aria-label={path ? `${alt} (photo unavailable${navigator.onLine ? '' : ' offline'})` : `${alt} (no photo)`}
          role="img"
        >
          <Shirt className="size-8" strokeWidth={1} aria-hidden />
        </div>
      ) : (
        <>
          {!ready && <div className="absolute inset-0 animate-shimmer bg-well" aria-hidden />}
          {url && (
            <img
              src={url}
              alt={alt}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              onLoad={() => {
                shown.add(url)
                setLoadedUrl(url)
              }}
              onError={() => {
                // A kept copy that broke, or an expired link: fetch it again before giving up.
                if (!(needFallback ? fallback : main).recover()) setFailed(true)
              }}
              className={cn('size-full object-cover transition-opacity duration-300', ready ? 'opacity-100' : 'opacity-0')}
            />
          )}
        </>
      )}
    </div>
  )
}
