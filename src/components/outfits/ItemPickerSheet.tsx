import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { BottomSheet, ButtonLink, Chip, ChipRow } from '@/components/common'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { WARDROBE_SECTIONS, type WardrobeSectionSlug } from '@/constants/categories'
import { applyWardrobeFilters, DEFAULT_FILTERS } from '@/features/clothing/filters'
import type { CategoryIndex, ClothingItem } from '@/features/clothing/types'
import { cn } from '@/utils/cn'

interface ItemPickerSheetProps {
  open: boolean
  onClose: () => void
  title: string
  section: WardrobeSectionSlug
  items: ClothingItem[]
  categories: CategoryIndex
  /** Pieces already in the outfit (shown with a tick). */
  selectedIds: ReadonlySet<string>
  onPick: (item: ClothingItem) => void
}

export function ItemPickerSheet(props: ItemPickerSheetProps) {
  return (
    <BottomSheet open={props.open} onClose={props.onClose} title={props.title}>
      {/* Remount per opening so search and section reset to the slot's defaults. */}
      {props.open && <PickerBody {...props} />}
    </BottomSheet>
  )
}

function PickerBody({ section: initialSection, items, categories, selectedIds, onPick }: ItemPickerSheetProps) {
  const [section, setSection] = useState<WardrobeSectionSlug>(initialSection)
  const [q, setQ] = useState('')
  const visible = useMemo(
    () => applyWardrobeFilters(items, { ...DEFAULT_FILTERS, section, q, sort: 'category' }, categories),
    [items, section, q, categories],
  )

  return (
    <div className="px-5 pb-6">
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" strokeWidth={1.5} aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search your wardrobe"
          placeholder="Search"
          className="h-11 w-full rounded-full border border-line bg-bg pr-4 pl-10 text-[15px] outline-none placeholder:text-muted focus:border-ink"
        />
      </div>
      <ChipRow label="Sections">
        {WARDROBE_SECTIONS.map((s) => (
          <Chip key={s.slug} selected={s.slug === section} onClick={() => setSection(s.slug)}>
            {s.label}
          </Chip>
        ))}
      </ChipRow>

      {visible.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-[15px]">{items.length === 0 ? 'Your wardrobe is empty' : 'Nothing here yet'}</p>
          <p className="mt-1 mb-4 text-sm text-muted">
            {q ? 'Try a different search.' : section !== 'all' ? 'Try another section, or add this piece first.' : 'Add clothes first, then build outfits from them.'}
          </p>
          {!q && (
            <ButtonLink to="/wardrobe/new" variant="secondary" size="sm">
              Add clothing
            </ButtonLink>
          )}
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-3 gap-x-2.5 gap-y-4">
          {visible.map((item) => {
            const selected = selectedIds.has(item.id)
            return (
              <li key={item.id}>
                <button type="button" onClick={() => onPick(item)} className="block w-full text-left active:opacity-75" aria-pressed={selected}>
                  <span className="relative block">
                    <ItemPhoto
                      path={item.thumbnail_path}
                      alt={item.name}
                      className={cn('aspect-[4/5] rounded-xl', selected && 'ring-2 ring-ink ring-offset-2 ring-offset-surface')}
                    />
                    {selected && (
                      <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-ink text-on-ink">
                        <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="mt-1.5 block truncate text-[12.5px] leading-snug">{item.name}</span>
                  {item.laundry_status === 'in_laundry' && <span className="block text-[11.5px] text-muted">In laundry</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
