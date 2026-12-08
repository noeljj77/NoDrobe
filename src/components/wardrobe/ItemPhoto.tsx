import { useState } from 'react'
import { Shirt } from 'lucide-react'
import { useSignedUrl } from '@/services/storage/signedUrls'
import { cn } from '@/utils/cn'

interface ItemPhotoProps {
  path: string | null | undefined
  alt: string
  className?: string
  /** Eager-load above-the-fold photos (detail screen); grids stay lazy. */
  priority?: boolean
}

/** A private wardrobe photo on its oat backing, with loading and missing states. */
export function ItemPhoto({ path, alt, className, priority }: ItemPhotoProps) {
  const { data: url, isError } = useSignedUrl(path)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const showPlaceholder = !path || isError || failed

  return (
    <div className={cn('relative overflow-hidden bg-well', className)}>
      {showPlaceholder ? (
        <div className="absolute inset-0 flex items-center justify-center text-muted/60" aria-label={path ? `${alt} (photo unavailable)` : `${alt} (no photo)`} role="img">
          <Shirt className="size-8" strokeWidth={1} aria-hidden />
        </div>
      ) : (
        <>
          {!loaded && <div className="absolute inset-0 animate-shimmer bg-well" aria-hidden />}
          {url && (
            <img
              src={url}
              alt={alt}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              className={cn('size-full object-cover transition-opacity duration-300', loaded ? 'opacity-100' : 'opacity-0')}
            />
          )}
        </>
      )}
    </div>
  )
}
