import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/utils/cn'

const iconButtonBase =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-tint ' +
  'transition-[background-color,transform] duration-150 active:scale-95 active:opacity-50 ' +
  'disabled:pointer-events-none disabled:opacity-40'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon-only controls need an accessible name. */
  label: string
  children: ReactNode
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} aria-label={label} title={label} className={cn(iconButtonBase, className)} {...rest}>
      {children}
    </button>
  )
})

interface IconLinkProps extends LinkProps {
  label: string
  children: ReactNode
}

export function IconLink({ label, className, children, ...rest }: IconLinkProps) {
  return (
    <Link aria-label={label} title={label} className={cn(iconButtonBase, className)} {...rest}>
      {children}
    </Link>
  )
}
