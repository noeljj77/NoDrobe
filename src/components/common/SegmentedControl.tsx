import { useId } from 'react'
import { cn } from '@/utils/cn'

interface Option<T extends string> {
  value: T
  label: string
}

interface SegmentedControlProps<T extends string> {
  label: string
  value: T
  options: readonly Option<T>[]
  onChange: (value: T) => void
}

/** Accessible single-choice control built on native radio inputs. */
export function SegmentedControl<T extends string>({ label, value, options, onChange }: SegmentedControlProps<T>) {
  const name = useId()
  return (
    <fieldset className="flex rounded-full bg-well p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((opt) => {
        const checked = opt.value === value
        return (
          <label
            key={opt.value}
            className={cn(
              'relative flex h-9 flex-1 cursor-pointer items-center justify-center rounded-full text-sm transition-colors',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink',
              checked ? 'bg-surface font-medium text-text shadow-[0_1px_3px_rgb(0_0_0/0.08)]' : 'text-muted',
            )}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={checked}
              onChange={() => onChange(opt.value)}
              className="sr-only"
            />
            {opt.label}
          </label>
        )
      })}
    </fieldset>
  )
}
