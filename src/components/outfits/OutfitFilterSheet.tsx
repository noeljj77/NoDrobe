import { BottomSheet, Button, Chip } from '@/components/common'
import { OCCASIONS, STYLES } from '@/features/clothing/options'
import { countOutfitRefinements, OUTFIT_SORTS, type OutfitFilters } from '@/features/outfits/filters'

interface Props {
  open: boolean
  onClose: () => void
  filters: OutfitFilters
  onChange: (patch: Partial<OutfitFilters>) => void
  resultCount: number
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line py-5 last:border-0">
      <h3 className="mb-3 text-sm font-medium">{title}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  )
}

export function OutfitFilterSheet({ open, onClose, filters, onChange, resultCount }: Props) {
  const active = countOutfitRefinements(filters)
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Filter & sort"
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" disabled={active === 0} onClick={() => onChange({ occasions: [], styles: [], favourites: false })}>
            Clear{active > 0 ? ` (${active})` : ''}
          </Button>
          <Button className="flex-[2]" onClick={onClose}>
            Show {resultCount} {resultCount === 1 ? 'outfit' : 'outfits'}
          </Button>
        </div>
      }
    >
      <div className="px-5">
        <Group title="Sort by">
          {OUTFIT_SORTS.map((o) => (
            <Chip key={o.value} selected={filters.sort === o.value} onClick={() => onChange({ sort: o.value })}>
              {o.label}
            </Chip>
          ))}
        </Group>
        <Group title="Show">
          <Chip selected={filters.favourites} onClick={() => onChange({ favourites: !filters.favourites })}>
            Favourites only
          </Chip>
        </Group>
        <Group title="Occasion">
          {OCCASIONS.map((o) => (
            <Chip key={o.value} selected={filters.occasions.includes(o.value)} onClick={() => onChange({ occasions: toggle(filters.occasions, o.value) })}>
              {o.label}
            </Chip>
          ))}
        </Group>
        <Group title="Style">
          {STYLES.map((o) => (
            <Chip key={o.value} selected={filters.styles.includes(o.value)} onClick={() => onChange({ styles: toggle(filters.styles, o.value) })}>
              {o.label}
            </Chip>
          ))}
        </Group>
      </div>
    </BottomSheet>
  )
}
