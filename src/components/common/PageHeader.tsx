import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router'
import { cn } from '@/utils/cn'
import { IconButton } from './IconButton'

interface PageHeaderProps {
  /** Omit (empty) on detail screens whose content supplies its own heading. */
  title: string
  /** Count shown after the title, e.g. "Wardrobe 42". */
  count?: number
  subtitle?: ReactNode
  /** Controls on the right of the top bar. */
  actions?: ReactNode
  /** Show a back button (secondary screens such as Settings or Wishlist). */
  back?: boolean | string
  className?: string
}

/** True once the page has scrolled past `offset` pixels. */
function useScrolledPast(offset: number) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      setPast(window.scrollY > offset)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [offset])
  return past
}

/**
 * iOS-style navigation: a translucent bar (back button, actions) fixed at the top, and a
 * large title below it. As the large title scrolls under the bar, the bar gets its blur
 * and hairline and shows the title small and centred.
 */
export function PageHeader({ title, count, subtitle, actions, back, className }: PageHeaderProps) {
  const navigate = useNavigate()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [titleHidden, setTitleHidden] = useState(false)
  const scrolled = useScrolledPast(4)

  useEffect(() => {
    const el = titleRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    // The bar covers the top 44 px plus the status bar; the title counts as hidden once under it.
    const observer = new IntersectionObserver(([entry]) => setTitleHidden(!entry!.isIntersecting), {
      rootMargin: '-64px 0px 0px 0px',
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [title])

  const goBack = () => {
    if (typeof back === 'string') navigate(back)
    else if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }
  const compactTitle = !!title && titleHidden

  return (
    <header className={className}>
      <div
        className={cn(
          'pt-safe fixed inset-x-0 top-0 z-30 transition-[background-color,border-color,backdrop-filter] duration-300 lg:left-24',
          'border-b',
          scrolled ? 'border-line/70 bg-bar backdrop-blur-xl backdrop-saturate-[1.8]' : 'border-transparent bg-transparent',
        )}
      >
        <div className="relative mx-auto flex h-11 max-w-3xl items-center justify-between px-2 lg:h-14 lg:px-8">
          {back ? (
            <IconButton label="Back" onClick={goBack}>
              <ChevronLeft className="size-7" strokeWidth={1.75} />
            </IconButton>
          ) : (
            <span />
          )}
          {title && (
            <p
              aria-hidden
              className={cn(
                'pointer-events-none absolute inset-x-16 truncate text-center text-[17px] font-semibold tracking-[-0.01em] text-text transition-[opacity,transform] duration-300 ease-[var(--ease-ios)]',
                compactTitle ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
              )}
            >
              {title}
            </p>
          )}
          <div className="flex items-center gap-1">{actions}</div>
        </div>
      </div>
      {/* Room for the bar */}
      <div className="h-11 lg:h-14" aria-hidden />

      {(title || subtitle) && (
        <div className="px-5 pt-1 pb-5 lg:px-10 lg:pt-4">
          {title && (
            <h1 ref={titleRef} className="font-display text-[34px] leading-[1.18] tracking-[0.005em] text-text lg:text-[40px]">
              {title}
              {count !== undefined && (
                <span className="ml-2 align-baseline font-sans text-[17px] font-normal tracking-normal text-muted tabular-nums">{count}</span>
              )}
            </h1>
          )}
          {subtitle && <p className="mt-1.5 max-w-prose text-[15px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
      )}
    </header>
  )
}
