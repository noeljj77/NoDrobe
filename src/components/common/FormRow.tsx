import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import { ChevronsUpDown } from 'lucide-react'

/** A field as a row of a <ListGroup>: label on the left, its control on the right. */
export function FormRow({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div className="px-4">
      <label className="flex min-h-12 items-center justify-between gap-4">
        <span className="shrink-0 text-[17px] tracking-[-0.01em]">{label}</span>
        {children}
      </label>
      {error && (
        <p role="alert" className="pb-3 text-right text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

interface MenuSelectProps extends ComponentPropsWithRef<'select'> {
  options: readonly { value: string; label: string }[]
  /** Text of the empty choice. */
  none?: string
}

/** A native select drawn as an iOS value row: on iPhone it opens the system menu. */
export function MenuSelect({ options, none = 'None', ...rest }: MenuSelectProps) {
  return (
    <span className="relative flex min-w-0 items-center text-muted">
      <select
        className="h-12 cursor-pointer appearance-none truncate bg-transparent pr-6 text-right outline-none [text-align-last:right] focus-visible:text-tint"
        {...rest}
      >
        <option value="">{none}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute right-0 size-4" strokeWidth={2} aria-hidden />
    </span>
  )
}

/** A labelled select shaped like a TextField, for forms whose fields sit side by side. */
export function SelectField({ label, options, none = 'None', ...rest }: MenuSelectProps & { label: string }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-medium">
        {label}
      </label>
      <span className="relative flex items-center">
        <select
          id={id}
          className="h-12 w-full cursor-pointer appearance-none truncate rounded-[14px] bg-field pr-9 pl-4 text-text outline-none focus:shadow-[0_0_0_2px_var(--c-ink)]"
          {...rest}
        >
          <option value="">{none}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronsUpDown className="pointer-events-none absolute right-3 size-4 text-muted" strokeWidth={2} aria-hidden />
      </span>
    </div>
  )
}
