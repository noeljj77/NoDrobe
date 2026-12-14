import { useId } from 'react'
import { Check } from 'lucide-react'
import { PALETTE } from '@/services/colour/palette'
import { cn } from '@/utils/cn'

interface ColourPickerProps {
  label: string
  value: string
  onChange: (value: string) => void
  /** Allow clearing the choice ("None"). */
  allowNone?: boolean
  hint?: string
}

/** The 16 NoDrobe colours as swatches. Native radios keep it accessible. */
export function ColourPicker({ label, value, onChange, allowNone, hint }: ColourPickerProps) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-2 text-[15px] font-medium">
        {label}
        {hint && <span className="ml-2 font-normal text-muted">{hint}</span>}
      </legend>
      <div className="grid grid-cols-8 gap-x-1 gap-y-2">
        {PALETTE.map((c) => {
          const selected = value === c.name
          return (
            <label key={c.name} className="flex cursor-pointer flex-col items-center gap-1" title={c.label}>
              <input
                type="radio"
                name={name}
                value={c.name}
                checked={selected}
                onChange={() => onChange(c.name)}
                onClick={() => allowNone && selected && onChange('')}
                className="peer sr-only"
              />
              <span
                className={cn(
                  'flex aspect-square w-full max-w-9 items-center justify-center rounded-full border transition-transform peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink',
                  selected ? 'scale-105 border-ink ring-2 ring-ink ring-offset-2 ring-offset-bg' : 'border-black/10 dark:border-white/25',
                )}
                style={{ backgroundColor: c.hex }}
              >
                {selected && (
                  <Check className="size-4" strokeWidth={2.5} style={{ color: ['black', 'navy', 'brown', 'burgundy', 'purple', 'olive', 'green', 'blue', 'red', 'grey'].includes(c.name) ? '#fff' : '#000' }} aria-hidden />
                )}
              </span>
              <span className={cn('text-[11px] leading-none tracking-[-0.02em]', selected ? 'text-text' : 'text-muted')}>{c.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
