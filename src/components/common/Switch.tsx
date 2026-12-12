import type { InputHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

/** An iOS switch: a native checkbox drawn as one. Wrap it in a <label> with its text. */
export function Switch({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'>) {
  return (
    <span className={cn('relative inline-flex h-[31px] w-[51px] shrink-0', className)}>
      <input type="checkbox" role="switch" className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-default" {...rest} />
      <span
        aria-hidden
        className="absolute inset-0 rounded-full bg-[rgb(120_120_128/0.3)] transition-colors duration-200 peer-checked:bg-[#34c759] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:opacity-40"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-0.5 left-0.5 size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.12)] transition-transform duration-250 ease-[var(--ease-ios)] peer-checked:translate-x-5"
      />
    </span>
  )
}
