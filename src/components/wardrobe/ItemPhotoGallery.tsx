import { useRef, useState } from 'react'
import type { ClothingItem } from '@/features/clothing/types'
import { cn } from '@/utils/cn'
import { ItemPhoto } from './ItemPhoto'

const SIDES = [
  { key: 'front', label: 'Front' },
  { key: 'back', label: 'Back' },
] as const

/**
 * The item's photo on its detail screen. With a back photo, swipe between front and
 * back (scroll snapping, so it feels native on iPhone) or use the Front · Back toggle.
 */
export function ItemPhotoGallery({ item, className }: { item: ClothingItem; className?: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const hasBack = !!(item.back_image_path || item.back_thumbnail_path)

  if (!hasBack) {
    return (
      <ItemPhoto
        path={item.image_path}
        fallbackPath={item.thumbnail_path}
        alt={item.name}
        priority
        className={cn('aspect-[4/5] w-full rounded-[var(--radius-photo)]', className)}
      />
    )
  }

  const show = (i: number) => {
    const el = scroller.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' })
    setIndex(i)
  }

  return (
    <div className={cn('w-full', className)}>
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
          if (i !== index) setIndex(i)
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-[var(--radius-photo)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Photos, swipe for the back"
        role="group"
      >
        <ItemPhoto
          path={item.image_path}
          fallbackPath={item.thumbnail_path}
          alt={`${item.name}, front`}
          priority
          className="aspect-[4/5] w-full shrink-0 snap-center"
        />
        <ItemPhoto
          path={item.back_image_path}
          fallbackPath={item.back_thumbnail_path}
          alt={`${item.name}, back`}
          className="aspect-[4/5] w-full shrink-0 snap-center"
        />
      </div>
      <div className="mt-3 flex justify-center">
        <div className="flex rounded-full bg-well p-0.5" role="group" aria-label="Show photo">
          {SIDES.map((side, i) => (
            <button
              key={side.key}
              type="button"
              aria-pressed={index === i}
              aria-label={`Show ${side.label.toLowerCase()}`}
              onClick={() => show(i)}
              className={cn(
                'h-8 min-w-16 rounded-full px-3 text-[13px] transition-colors',
                index === i ? 'bg-surface font-medium text-text shadow-[0_1px_3px_rgb(0_0_0/0.08)]' : 'text-muted',
              )}
            >
              {side.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
