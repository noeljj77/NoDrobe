import { BottomSheet, ListGroup, Switch } from '@/components/common'
import type { DiscoverOptions } from '@/features/discover/params'

const OPTIONS: readonly { key: keyof DiscoverOptions; label: string; description: string }[] = [
  { key: 'accessories', label: 'Accessories', description: 'Add a watch, belt or bag where it suits' },
  { key: 'allowPartial', label: 'Allow partial outfits', description: 'Suggest what it can when a slot has nothing clean' },
  { key: 'ignoreHistory', label: 'Ignore wear history', description: 'Include what you wore or were shown recently' },
]

/** The settings behind Discover's suggestions: set once, rarely changed. */
export function OptionsSheet({ open, onClose, options, onChange }: { open: boolean; onClose: () => void; options: DiscoverOptions; onChange: (next: DiscoverOptions) => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Suggestion options">
      <div className="-mb-4 pt-1">
        <ListGroup>
          {OPTIONS.map((o) => (
            <label key={o.key} className="flex min-h-14 cursor-pointer items-center gap-4 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] leading-snug tracking-[-0.01em]">{o.label}</span>
                <span className="mt-0.5 block text-[14px] leading-snug text-muted">{o.description}</span>
              </span>
              <Switch checked={options[o.key]} onChange={(e) => onChange({ ...options, [o.key]: e.target.checked })} aria-label={o.label} />
            </label>
          ))}
        </ListGroup>
      </div>
    </BottomSheet>
  )
}
