import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean
}

/** Toggleable filter chip. Selected chips use ink fill. */
export function Chip({ selected, className, children, type = 'button', ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm whitespace-nowrap',
        'transition-colors duration-150 active:scale-[0.97]',
        selected ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-text',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Horizontally scrolling row of chips that bleeds to the screen edges. */
export function ChipRow({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 lg:-mx-10 lg:px-10">
      {children}
    </div>
  )
}
