import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router'
import { cn } from '@/utils/cn'
import { IconButton } from './IconButton'

interface PageHeaderProps {
  /** Omit (empty) on detail screens whose content supplies its own heading. */
  title: string
  /** Lookbook-style count set as a superscript after the title, e.g. "Wardrobe ⁴²". */
  count?: number
  subtitle?: ReactNode
  /** Controls on the right of the top bar. */
  actions?: ReactNode
  /** Show a back button (secondary screens such as Settings or Wishlist). */
  back?: boolean | string
  className?: string
}

export function PageHeader({ title, count, subtitle, actions, back, className }: PageHeaderProps) {
  const navigate = useNavigate()
  const goBack = () => {
    if (typeof back === 'string') navigate(back)
    else if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  return (
    <header className={cn('px-5 lg:px-10 lg:pt-10', title ? 'pb-5' : 'pb-2', back || actions ? 'pt-3' : 'pt-10', className)}>
      {(back || actions) && (
        <div className="-mx-2 mb-2 flex h-11 items-center justify-between">
          {back ? (
            <IconButton label="Back" onClick={goBack}>
              <ChevronLeft className="size-6" strokeWidth={1.5} />
            </IconButton>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-1">{actions}</div>
        </div>
      )}
      {title && (
        <h1 className="font-display text-[2.75rem] leading-[1.02] font-normal tracking-[-0.02em] text-text">
          {title}
          {count !== undefined && (
            <sup className="ml-1.5 align-super font-sans text-sm font-normal tracking-normal text-muted tabular-nums">
              {count}
            </sup>
          )}
        </h1>
      )}
      {subtitle && <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted">{subtitle}</p>}
    </header>
  )
}
