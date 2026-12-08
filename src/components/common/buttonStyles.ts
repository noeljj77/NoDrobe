import { cn } from '@/utils/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface StyleOptions {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
}

const base =
  'inline-flex select-none items-center justify-center gap-2 rounded-full font-medium tracking-[-0.005em] ' +
  'transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.97] ' +
  'disabled:pointer-events-none disabled:opacity-40'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-on-ink',
  secondary: 'border border-line bg-surface text-text active:bg-well',
  ghost: 'text-text active:bg-well',
  danger: 'border border-danger/30 bg-surface text-danger active:bg-danger/10',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-5 text-[15px]',
  lg: 'h-13 px-6 text-base',
}

export function buttonClasses({ variant = 'primary', size = 'md', fullWidth }: StyleOptions = {}) {
  return cn(base, variants[variant], sizes[size], fullWidth && 'w-full')
}
