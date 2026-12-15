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

/** Dark swatches get a white tick, light ones a black tick. */
const isDark = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 150
}

/** NoDrobe's colours as swatches. Native radios keep it accessible. */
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
                  <Check className="size-4" strokeWidth={2.5} style={{ color: isDark(c.hex) ? '#fff' : '#000' }} aria-hidden />
                )}
              </span>
              <span className={cn('text-center text-[9.5px] leading-[1.1] tracking-[-0.03em] min-[375px]:text-[11px] min-[375px]:tracking-[-0.02em]', selected ? 'text-text' : 'text-muted')}>{c.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
