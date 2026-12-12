import { forwardRef, useId, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string }>(
  function TextArea({ label, error, hint, ...rest }, ref) {
    const id = useId()
    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-[15px] font-medium">
          {label}
          {hint && <span className="ml-2 font-normal text-muted">{hint}</span>}
        </label>
        <textarea
          ref={ref}
          id={id}
          rows={3}
          aria-invalid={error ? true : undefined}
          className={cn('w-full resize-y rounded-[14px] bg-field px-4 py-3 text-text outline-none', error ? 'shadow-[0_0_0_2px_var(--c-danger)]' : 'focus:shadow-[0_0_0_2px_var(--c-ink)]')}
          {...rest}
        />
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
      </div>
    )
  },
)
