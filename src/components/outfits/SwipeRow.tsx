import { memo, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { Lock, LockOpen, X } from 'lucide-react'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import type { ClothingItem } from '@/features/clothing/types'
import { cn } from '@/utils/cn'

interface SwipeRowProps {
  id: string
  /** The slot, e.g. "Top". */
  label: string
  /** What to say when there's nothing for this slot. */
  emptyText: string
  options: ClothingItem[]
  value: string | null
  locked: boolean
  /** Shoes and accessories are shown smaller, as they'd look in the outfit. */
  small?: boolean
  onChange: (id: string, itemId: string) => void
  onBrowse: (id: string) => void
  onToggleLock: (id: string) => void
  onRemove: (id: string) => void
}

/** Photos are only loaded this close to the middle. */
const NEAR = 4

/**
 * One slot of the outfit: swipe through the clothes that fit it, the one in the middle is worn.
 * Built on native scroll snapping, so it moves like any iPhone carousel. Arrow keys work too.
 */
export const SwipeRow = memo(function SwipeRow({ id, label, emptyText, options, value, locked, small, onChange, onBrowse, onToggleLock, onRemove }: SwipeRowProps) {
  const scroller = useRef<HTMLDivElement>(null)
  /** Where the app (not a finger) is moving the row: pieces passing by don't count. */
  const heading = useRef<number | null>(null)
  /** The piece last chosen by swiping; the row is already there. */
  const swiped = useRef<string | null>(null)
  const drawn = useRef<ClothingItem[] | null>(null)
  const index = Math.max(0, options.findIndex((o) => o.id === value))
  const current = options[index]

  const step = () => {
    const [a, b] = (scroller.current?.children ?? []) as unknown as HTMLElement[]
    return a && b ? b.offsetLeft - a.offsetLeft : 0
  }

  // Follow changes made elsewhere: shuffle, the browse sheet, another row taking a piece.
  useLayoutEffect(() => {
    const el = scroller.current
    const size = step()
    const first = drawn.current === null
    const relisted = drawn.current !== options
    drawn.current = options
    if (!el || !size) return
    if (swiped.current === value && !relisted) return
    swiped.current = null
    const from = Math.round(el.scrollLeft / size)
    if (from === index && !first) return
    const smooth = !relisted
    heading.current = index
    if (smooth && Math.abs(index - from) > NEAR) el.scrollTo({ left: (index + (from < index ? -NEAR : NEAR)) * size, behavior: 'instant' })
    el.scrollTo({ left: index * size, behavior: smooth ? 'smooth' : 'instant' })
    if (Math.round(el.scrollLeft / size) === index) heading.current = null
  }, [index, options, value])

  const onScroll = () => {
    const size = step()
    if (!size || !scroller.current) return
    const at = Math.min(options.length - 1, Math.max(0, Math.round(scroller.current.scrollLeft / size)))
    if (heading.current !== null) {
      if (at === heading.current) heading.current = null
      return
    }
    const piece = options[at]
    if (piece && piece.id !== value) {
      swiped.current = piece.id
      onChange(id, piece.id)
    }
  }

  const go = (to: number) => {
    const piece = options[to]
    if (piece && !locked) onChange(id, piece.id)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    go(index + (e.key === 'ArrowRight' ? 1 : -1))
  }
  const byHand = () => {
    heading.current = null
  }

  return (
    <div role="group" aria-label={label} style={{ '--w': small ? '104px' : '156px' } as CSSProperties}>
      {options.length === 0 ? (
        <div className="flex h-28 flex-col items-center justify-center gap-1 text-[15px]">
          <p className="text-muted">{emptyText}</p>
          <Link to="/wardrobe/new" className="flex h-9 items-center font-medium text-tint active:opacity-50">
            Add clothing
          </Link>
        </div>
      ) : (
        <div
          ref={scroller}
          onScroll={onScroll}
          onTouchStart={byHand}
          onWheel={byHand}
          onKeyDown={onKeyDown}
          className={cn('no-scrollbar relative flex snap-x snap-mandatory gap-2 overscroll-x-contain px-[calc(50%-var(--w)/2)]', locked ? 'overflow-x-hidden' : 'overflow-x-auto')}
        >
          {options.map((item, i) => {
            const worn = i === index
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={worn ? 0 : -1}
                data-worn={worn ? item.id : undefined}
                aria-label={worn ? `${item.name}, browse all` : `Choose ${item.name}`}
                disabled={locked && !worn}
                onClick={() => (worn ? onBrowse(id) : go(i))}
                className={cn(
                  'aspect-[4/5] w-[var(--w)] shrink-0 snap-center transition-[opacity,scale] duration-300 ease-[var(--ease-ios)]',
                  worn ? 'active:scale-[0.97]' : locked ? 'scale-[0.84] opacity-10' : 'scale-[0.84] opacity-45',
                )}
              >
                {Math.abs(i - index) <= NEAR && <ItemPhoto path={item.thumbnail_path} alt="" priority className="size-full rounded-[var(--radius-photo)]" />}
              </button>
            )
          })}
        </div>
      )}

      <div className="flex h-12 items-center px-2">
        <button
          type="button"
          aria-pressed={locked}
          aria-label={`Keep ${current?.name ?? label} when shuffling`}
          disabled={!current}
          onClick={() => onToggleLock(id)}
          className={cn('flex size-11 items-center justify-center rounded-full active:opacity-50 disabled:invisible', locked ? 'text-tint' : 'text-muted')}
        >
          {locked ? <Lock className="size-[18px]" strokeWidth={2.25} aria-hidden /> : <LockOpen className="size-[18px]" strokeWidth={1.75} aria-hidden />}
        </button>
        <p className="min-w-0 flex-1 text-center" aria-live="polite">
          <span className="block truncate text-[15px] leading-tight font-medium">{current?.name ?? label}</span>
          {current && (
            <span className="block truncate text-[13px] leading-tight text-muted tabular-nums">
              {current.laundry_status === 'in_laundry' ? 'In the laundry' : label}
              {options.length > 1 && ` · ${index + 1} of ${options.length}`}
            </span>
          )}
        </p>
        <button
          type="button"
          aria-label={`Remove ${current?.name ?? label.toLowerCase()}`}
          onClick={() => onRemove(id)}
          className="flex size-11 items-center justify-center rounded-full text-muted active:opacity-50"
        >
          <X className="size-[18px]" strokeWidth={1.75} aria-hidden />
        </button>
      </div>
    </div>
  )
})
