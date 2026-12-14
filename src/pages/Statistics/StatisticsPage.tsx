import { useMemo, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatDistanceToNowStrict, parseISO } from 'date-fns'
import { BarChart3, Plus } from 'lucide-react'
import { ButtonLink, EmptyState, PageHeader, SegmentedControl, Skeleton } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { BarList } from '@/components/statistics/BarList'
import { MonthlyBars } from '@/components/statistics/MonthlyBars'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { formatPrice } from '@/constants/currency'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { useWearBetween } from '@/features/calendar/hooks'
import { useCategories } from '@/features/clothing/hooks'
import type { ClothingItem } from '@/features/clothing/types'
import { outfitPieces } from '@/features/outfits/builder'
import { useItemMap, useOutfits } from '@/features/outfits/hooks'
import { computeUsage, USAGE_RANGES, type UsageRange } from '@/features/statistics/usage'
import { computeWardrobe } from '@/features/statistics/wardrobe'
import { getColour } from '@/services/colour/palette'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

const TABS = [
  { value: 'wardrobe', label: 'Wardrobe' },
  { value: 'wearing', label: 'Wearing' },
] as const

const percent = (part: number, whole: number) => `${Math.round((part / Math.max(1, whole)) * 100)}%`
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function StatisticsPage() {
  useDocumentTitle('Statistics')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'wearing' ? 'wearing' : 'wardrobe'

  return (
    <>
      <PageHeader title="Statistics" back="/" subtitle="Counted from your own records: nothing is estimated." />
      <div className="px-5 pb-12 md:max-w-2xl lg:px-10">
        <div className="mb-6">
          <SegmentedControl
            label="Statistics about"
            value={tab}
            options={TABS}
            onChange={(v) =>
              setParams(
                (p) => {
                  const next = new URLSearchParams(p)
                  if (v === 'wearing') next.set('tab', 'wearing')
                  else next.delete('tab')
                  return next
                },
                { replace: true },
              )
            }
          />
        </div>
        {tab === 'wardrobe' ? <WardrobeTab /> : <WearingTab />}
      </div>
    </>
  )
}

function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-48 rounded-2xl" />
    </div>
  )
}

function WardrobeTab() {
  const today = toDateKey(new Date())
  const { data: items, isPending } = useItemMap()
  const outfits = useOutfits()
  const { index: categories, isPending: categoriesPending } = useCategories()

  const stats = useMemo(
    () =>
      items
        ? computeWardrobe({ items, outfits: outfits.data ?? [], categories, colourLabel: (c) => getColour(c)?.label ?? c, today })
        : null,
    [items, outfits.data, categories, today],
  )

  if (isPending || categoriesPending) return <Loading />
  if (!stats || stats.size === 0) {
    return (
      <EmptyState
        icon={<BarChart3 />}
        title="Nothing to count yet"
        description="Add clothes to see your wardrobe by category, colour, brand and value."
        action={<ButtonLink to="/wardrobe/new" icon={<Plus className="size-4" />}>Add clothing</ButtonLink>}
      />
    )
  }

  return (
    <>
      <dl className="mb-10 grid grid-cols-2 gap-3">
        <Tile label="Pieces" value={stats.size} note={plural(stats.sections.length, 'category', 'categories')} />
        <Tile
          label="Wardrobe value"
          value={stats.priced ? formatPrice(stats.value) : '—'}
          note={stats.unpriced ? `${plural(stats.unpriced, 'piece')} without a price` : 'from purchase prices'}
        />
        <Tile label="Average price" value={stats.priced ? formatPrice(Math.round(stats.value / stats.priced)) : '—'} note={stats.priced ? `of ${plural(stats.priced, 'priced piece')}` : 'add prices to see this'} />
        <Tile label="Outfits" value={stats.outfits} note={stats.outfits ? 'saved' : 'none saved yet'} />
      </dl>

      <Section title="By category">
        <div className={CHART}>
        <BarList
          label="Pieces per category"
          rows={stats.sections.map((s) => ({ key: s.key, label: s.label, value: s.count, display: `${s.count} · ${percent(s.count, stats.size)}` }))}
        />
        </div>
      </Section>

      <Section title="By colour" hint={stats.noColour ? `Main colour of each piece; ${plural(stats.noColour, 'piece')} without one` : 'Main colour of each piece'}>
        {stats.colours.length === 0 ? (
          <p className="text-[15px] text-muted">Set a main colour on your pieces to see this.</p>
        ) : (
          <div className={CHART}>
          <BarList
            label="Pieces per main colour"
            rows={stats.colours.slice(0, 8).map((c) => ({
              key: c.key,
              label: c.label,
              value: c.count,
              display: `${c.count} · ${percent(c.count, stats.size)}`,
              marker: <span className="size-3.5 shrink-0 rounded-full border border-black/10 dark:border-white/25" style={{ backgroundColor: getColour(c.key)?.hex }} aria-hidden />,
            }))}
          />
          </div>
        )}
        {stats.colours.length > 8 && <p className="mt-3 text-[13px] text-muted">and {plural(stats.colours.length - 8, 'more colour')}</p>}
      </Section>

      <Section title="Brands" hint={stats.noBrand ? `${plural(stats.noBrand, 'piece')} without a brand` : undefined}>
        {stats.brands.length === 0 ? (
          <p className="text-[15px] text-muted">Add a brand to your pieces to see which you buy most.</p>
        ) : (
          <div className={CHART}>
          <table className="w-full table-fixed text-[15px]">
            <caption className="sr-only">Brands by number of pieces</caption>
            <thead className="text-[12px] text-muted">
              <tr className="border-b border-line">
                <th scope="col" className="w-1/2 pb-2 text-left font-normal">Brand</th>
                <th scope="col" className="pb-2 text-right font-normal">Pieces</th>
                <th scope="col" className="pb-2 text-right font-normal">Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {stats.brands.map((b) => (
                <tr key={b.brand}>
                  <th scope="row" className="truncate py-3 text-left font-normal">{b.brand}</th>
                  <td className="py-3 text-right tabular-nums">{b.pieces}</td>
                  <td className="py-3 text-right text-muted tabular-nums">{b.value ? formatPrice(b.value) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </Section>

      {stats.outfitMonths.length > 1 && (
        <Section title="Outfits created" hint="Per month, over the last year">
          <div className={CHART}>
          <MonthlyBars data={stats.outfitMonths.map((m) => ({ month: m.month, value: m.count }))} caption="Outfits created per month" valueLabel="Outfits created" />
          </div>
        </Section>
      )}
    </>
  )
}

function WearingTab() {
  const today = toDateKey(new Date())
  const [params, setParams] = useSearchParams()
  const range: UsageRange = USAGE_RANGES.some((r) => r.value === params.get('range')) ? (params.get('range') as UsageRange) : '90d'
  const { data: itemsList, map: items, isPending: itemsPending } = useItemMap()
  const outfits = useOutfits()
  const { index: categories } = useCategories()
  // All wear history: one row per piece per day, small enough to compute on the phone.
  const wear = useWearBetween('1900-01-01', today)

  const stats = useMemo(
    () => (itemsList && wear.data ? computeUsage({ items: itemsList, outfits: outfits.data ?? [], wear: wear.data, range, today }) : null),
    [itemsList, outfits.data, wear.data, range, today],
  )

  if (itemsPending || wear.isPending) return <Loading />
  if (wear.error) return <p role="alert" className="text-[15px] text-muted">{wear.error.message}</p>
  if (!stats || (wear.data ?? []).length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 />}
        title="Nothing worn logged yet"
        description="Log what you wear (Wore it today on a piece or an outfit, or from the calendar). Your most and least worn pieces and habits appear here."
      />
    )
  }

  const total = itemsList?.length ?? 0
  return (
    <>
      <div className="mb-6">
        <SegmentedControl
          label="Period"
          value={range}
          options={USAGE_RANGES.map((r) => ({ value: r.value, label: r.label }))}
          onChange={(v) =>
            setParams(
              (p) => {
                const next = new URLSearchParams(p)
                if (v === '90d') next.delete('range')
                else next.set('range', v)
                return next
              },
              { replace: true },
            )
          }
        />
      </div>

      <dl className="mb-10 grid grid-cols-2 gap-3">
        <Tile label="Days logged" value={stats.daysLogged} note={`${stats.wearsPerWeek} per week`} />
        <Tile label="Pieces worn" value={`${stats.piecesWorn}`} note={`${Math.round(stats.wardrobeShare * 100)}% of ${total} pieces`} />
        <Tile label="Total wears" value={stats.wears} />
        <Tile label={range === 'all' ? 'Never worn' : 'Not worn'} value={stats.neverWorn.length} note={range === 'all' ? 'since added' : 'owned all that time'} />
      </dl>

      {stats.months.length > 1 && (
        <Section title="Days logged per month">
          <div className={CHART}>
          <MonthlyBars data={stats.months.map((m) => ({ month: m.month, value: m.days }))} caption="Days with clothes logged, per month" valueLabel="Days logged" />
          </div>
        </Section>
      )}

      {stats.sectionWears.length > 0 && (
        <Section title="Most worn categories" hint="Share of everything worn in this period">
          <div className={CHART}>
          <BarList
            label="Wears per category"
            rows={stats.sectionWears.map((s) => ({
              key: s.categoryId,
              label: categories.byId.get(s.categoryId)?.name ?? 'Other',
              value: s.wears,
              display: `${percent(s.wears, stats.wears)} · ${s.wears}×`,
            }))}
          />
          </div>
        </Section>
      )}

      <Section title="Most worn">
        <ItemList rows={stats.mostWorn.map((x) => ({ item: x.item, trailing: `${x.count}×` }))} empty="Nothing worn in this period." />
      </Section>

      {stats.leastWorn.length > 0 && (
        <Section title="Least worn" hint="Worn, but less than most pieces">
          <ItemList rows={stats.leastWorn.map((x) => ({ item: x.item, trailing: `${x.count}×` }))} />
        </Section>
      )}

      <Section title={range === 'all' ? 'Never worn' : 'Not worn'} hint={range === 'all' ? undefined : 'Owned for the whole period'}>
        <ItemList
          rows={stats.neverWorn.slice(0, 8).map((item) => ({ item, trailing: `added ${formatDistanceToNowStrict(parseISO(item.created_at))} ago` }))}
          empty="Everything you own was worn in this period."
        />
        {stats.neverWorn.length > 8 && <p className="mt-2 text-[13px] text-muted">and {stats.neverWorn.length - 8} more</p>}
        {stats.neverWorn.length > 0 && (
          <Link to="/discover" className="mt-1 inline-flex h-11 items-center text-[17px] text-tint active:opacity-50">
            Get outfit ideas
          </Link>
        )}
      </Section>

      <Section title="Most worn combinations" hint="Pieces worn together on more than one day">
        {stats.combinations.length === 0 ? (
          <p className="text-[15px] text-muted">Wear the same combination twice to see it here.</p>
        ) : (
          <ul className="list-card">
            {stats.combinations.map((c) => {
              const pieces = c.itemIds.map((id) => items.get(id)).filter((i): i is ClothingItem => !!i)
              const body = (
                <>
                  <OutfitCollage pieces={pieces} label="" className="size-12 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{c.outfit?.name ?? pieces.map((p) => p.name).join(' + ')}</span>
                    {c.outfit && <span className="block truncate text-[12px] text-muted">{pieces.map((p) => p.name).join(' + ')}</span>}
                  </span>
                  <span className="shrink-0 text-[15px] tabular-nums">{c.count}×</span>
                </>
              )
              return (
                <li key={c.itemIds.join('+')}>
                  {c.outfit ? (
                    <Link to={`/outfits/${c.outfit.id}`} className="flex items-center gap-3 py-2.5 active:opacity-60">{body}</Link>
                  ) : (
                    <div className="flex items-center gap-3 py-2">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <Section title="Favourite outfits">
        {stats.favourites.length === 0 ? (
          <p className="text-[15px] text-muted">Tap the heart on an outfit to see how often you wear your favourites.</p>
        ) : (
          <ul className="list-card">
            {stats.favourites.map(({ outfit, days }) => (
              <li key={outfit.id}>
                <Link to={`/outfits/${outfit.id}`} className="flex items-center gap-3 py-2.5 active:opacity-60">
                  <OutfitCollage pieces={outfitPieces(outfit, items)} label="" className="size-12 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1 truncate text-[15px]">{outfit.name}</span>
                  <span className="shrink-0 text-[13px] text-muted">{days ? `worn ${plural(days, 'day')}` : 'not worn'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  )
}

function Tile({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="rounded-[20px] bg-field p-4">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="mt-1 truncate font-display text-[28px] leading-none font-semibold tracking-[-0.02em] tabular-nums">{value}</dd>
      {note && <dd className="mt-1.5 text-[12px] text-muted">{note}</dd>}
    </div>
  )
}

/** Charts sit on a card; lists bring their own. */
const CHART = 'rounded-[20px] bg-field p-4'

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="font-display text-[1.375rem] leading-tight tracking-[-0.01em]">{title}</h2>
      {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

function ItemList({ rows, empty }: { rows: { item: ClothingItem; trailing: string }[]; empty?: string }) {
  if (rows.length === 0) return <p className="text-[15px] text-muted">{empty}</p>
  return (
    <ul className="list-card">
      {rows.map(({ item, trailing }) => (
        <li key={item.id}>
          <Link to={`/wardrobe/${item.id}`} className="flex items-center gap-3 py-2.5 active:opacity-60">
            <ItemPhoto path={item.thumbnail_path} alt="" className="aspect-[4/5] w-10 shrink-0 rounded-md" />
            <span className="min-w-0 flex-1 truncate text-[15px]">{item.name}</span>
            <span className="shrink-0 text-[13px] text-muted tabular-nums">{trailing}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
