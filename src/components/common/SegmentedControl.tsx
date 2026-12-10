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
    <fieldset className="flex rounded-[10px] bg-well p-[3px]">
      <legend className="sr-only">{label}</legend>
      {options.map((opt) => {
        const checked = opt.value === value
        return (
          <label
            key={opt.value}
            className={cn(
              'relative flex h-8 flex-1 cursor-pointer items-center justify-center rounded-[8px] text-[13px] transition-[background-color,color,box-shadow] duration-200 ease-[var(--ease-ios)]',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink',
              checked ? 'bg-surface font-semibold text-text shadow-[0_3px_8px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)] dark:bg-[#636366]' : 'text-text/80',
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
