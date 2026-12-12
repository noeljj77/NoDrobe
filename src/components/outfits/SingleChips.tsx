import { Chip } from '@/components/common'
import { labelFor, type Option } from '@/features/clothing/options'

/** Wrapping single-choice chips; tapping the chosen one clears it. */
export function SingleChips({ label, options, value, onChange }: { label: string; options: readonly Option[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-[15px] font-medium">
        {label}
        {value && <span className="ml-2 font-normal text-muted">{labelFor(options, value)}</span>}
      </p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o.value} selected={value === o.value} onClick={() => onChange(value === o.value ? '' : o.value)}>
            {o.label}
          </Chip>
        ))}
      </div>
    </div>
  )
}
