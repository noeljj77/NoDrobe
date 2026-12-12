import type { ReactNode } from 'react'
import { Chip, ChipRow } from '@/components/common'
import type { Option } from '@/features/clothing/options'

interface MultiProps {
  label: string
  options: readonly Option[]
  value: string[]
  onChange: (value: string[]) => void
  /** Wrap onto several lines instead of scrolling horizontally. */
  wrap?: boolean
}

export function ChipMultiSelect({ label, options, value, onChange, wrap = true }: MultiProps) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  const chips = options.map((o) => (
    <Chip key={o.value} selected={value.includes(o.value)} onClick={() => toggle(o.value)}>
      {o.label}
    </Chip>
  ))
  return (
    <div>
      <p className="mb-2 text-[15px] font-medium" id={`${label}-label`}>
        {label}
      </p>
      {wrap ? (
        <div role="group" aria-labelledby={`${label}-label`} className="flex flex-wrap gap-2">
          {chips}
        </div>
      ) : (
        <ChipRow label={label}>{chips}</ChipRow>
      )}
    </div>
  )
}

interface SingleProps {
  label: string
  options: readonly Option[]
  value: string
  onChange: (value: string) => void
  error?: string
  /** Extra control after the options (e.g. "New type"). */
  trailing?: ReactNode
}

/** Single choice as chips (tap again to keep it; use for required picks). */
export function ChipSingleSelect({ label, options, value, onChange, error, trailing }: SingleProps) {
  return (
    <div>
      <p className="mb-2 text-[15px] font-medium" id={`${label}-single`}>
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={`${label}-single`} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o.value} role="radio" aria-checked={value === o.value} aria-pressed={undefined} selected={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </Chip>
        ))}
        {trailing}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
