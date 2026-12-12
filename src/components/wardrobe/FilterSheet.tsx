import { BottomSheet, Button, Chip } from '@/components/common'
import { clearRefinements, countActiveFilters, SORT_OPTIONS, type WardrobeFilters } from '@/features/clothing/filters'
import { LAUNDRY_STATUSES, OCCASIONS, SEASONS, STYLES, type Option } from '@/features/clothing/options'
import type { CategoryIndex } from '@/features/clothing/types'
import { PALETTE } from '@/services/colour/palette'
import { cn } from '@/utils/cn'

interface FilterSheetProps {
  open: boolean
  onClose: () => void
  filters: WardrobeFilters
  onChange: (patch: Partial<WardrobeFilters>) => void
  categories: CategoryIndex
  brands: string[]
  /** Palette colours present in the wardrobe. */
  colours: string[]
  resultCount: number
}

const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line py-5 last:border-0">
      <h3 className="mb-3 text-[15px] font-medium">{title}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  )
}

function Chips<T extends string>({ options, value, onChange }: { options: readonly Option<T>[]; value: T[]; onChange: (v: T[]) => void }) {
  return options.map((o) => (
    <Chip key={o.value} selected={value.includes(o.value)} onClick={() => onChange(toggle(value, o.value))}>
      {o.label}
    </Chip>
  ))
}

export function FilterSheet({ open, onClose, filters, onChange, categories, brands, colours, resultCount }: FilterSheetProps) {
  const section = filters.section === 'all' ? null : categories.bySlug.get(filters.section)
  const subOptions = section ? (categories.children.get(section.id) ?? []).map((c) => ({ value: c.id, label: c.name })) : []
  const colourOptions = PALETTE.filter((c) => colours.includes(c.name))
  const active = countActiveFilters(filters)

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Filter & sort"
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" disabled={active === 0} onClick={() => onChange(clearRefinements(filters))}>
            Clear{active > 0 ? ` (${active})` : ''}
          </Button>
          <Button className="flex-[2]" onClick={onClose}>
            Show {resultCount} {resultCount === 1 ? 'piece' : 'pieces'}
          </Button>
        </div>
      }
    >
      <div>
        <Group title="Sort by">
          {SORT_OPTIONS.map((o) => (
            <Chip key={o.value} selected={filters.sort === o.value} onClick={() => onChange({ sort: o.value })}>
              {o.label}
            </Chip>
          ))}
        </Group>

        <Group title="Show">
          <Chip selected={filters.favourites} onClick={() => onChange({ favourites: !filters.favourites })}>
            Favourites only
          </Chip>
          <Chips options={LAUNDRY_STATUSES} value={filters.laundry} onChange={(laundry) => onChange({ laundry })} />
        </Group>

        {subOptions.length > 0 && (
          <Group title={`Type of ${section!.name.toLowerCase()}`}>
            <Chips options={subOptions} value={filters.subcategories} onChange={(subcategories) => onChange({ subcategories })} />
          </Group>
        )}

        {colourOptions.length > 0 && (
          <Group title="Colour">
            {colourOptions.map((c) => (
              <Chip
                key={c.name}
                selected={filters.colours.includes(c.name)}
                onClick={() => onChange({ colours: toggle(filters.colours, c.name) })}
                className="pl-2"
              >
                <span className={cn('size-5 rounded-full border border-black/10 dark:border-white/25')} style={{ backgroundColor: c.hex }} aria-hidden />
                {c.label}
              </Chip>
            ))}
          </Group>
        )}

        {brands.length > 0 && (
          <Group title="Brand">
            <Chips options={brands.map((b) => ({ value: b, label: b }))} value={filters.brands} onChange={(b) => onChange({ brands: b })} />
          </Group>
        )}

        <Group title="Occasion">
          <Chips options={OCCASIONS} value={filters.occasions} onChange={(occasions) => onChange({ occasions })} />
        </Group>
        <Group title="Style">
          <Chips options={STYLES} value={filters.styles} onChange={(styles) => onChange({ styles })} />
        </Group>
        <Group title="Season">
          <Chips options={SEASONS} value={filters.seasons} onChange={(seasons) => onChange({ seasons })} />
        </Group>
      </div>
    </BottomSheet>
  )
}
