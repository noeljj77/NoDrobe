import { cn } from '@/utils/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface StyleOptions {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
}

const base =
  'inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.005em] ' +
  'transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.97] ' +
  'disabled:pointer-events-none disabled:opacity-40'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-on-ink',
  secondary: 'bg-fill text-tint active:opacity-60',
  ghost: 'text-tint active:opacity-50',
  danger: 'bg-danger/10 text-danger active:bg-danger/20 dark:bg-danger/20',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-5 text-[15px]',
  lg: 'h-[50px] px-6 text-[17px]',
}

export function buttonClasses({ variant = 'primary', size = 'md', fullWidth }: StyleOptions = {}) {
  return cn(base, variants[variant], sizes[size], fullWidth && 'w-full')
}
