import { format, parseISO } from 'date-fns'
import { LAUNDRY_STATUSES, labelFor } from '@/features/clothing/options'
import type { FieldChange, OutboxEntry } from '@/services/offline/outbox'

function valueLabel(field: FieldChange['field'], value: FieldChange['to']): string {
  if (field === 'laundry_status') return labelFor(LAUNDRY_STATUSES, String(value))
  if (field === 'is_favourite') return value ? 'favourite' : 'not a favourite'
  return value ? `${value} ${value === 1 ? 'star' : 'stars'}` : 'no rating'
}

/** "Navy shirt: In laundry", "Weekend outfit worn on 9 Dec". */
export function describeChange(entry: OutboxEntry): string {
  const c = entry.change
  if (c.kind === 'field') return `${c.label}: ${valueLabel(c.field, c.to)}`
  if (c.kind === 'unwear') return `${c.label} not worn on ${format(parseISO(c.wornOn), 'd MMM')}`
  return `${c.label} worn on ${format(parseISO(c.wornOn), 'd MMM')}`
}

/** For a conflict: what each side holds now. */
export function describeConflict(entry: OutboxEntry): { mine: string; theirs: string } | null {
  const c = entry.change
  if (c.kind !== 'field' || entry.status !== 'conflict') return null
  return { mine: valueLabel(c.field, c.to), theirs: valueLabel(c.field, entry.serverValue ?? null) }
}
