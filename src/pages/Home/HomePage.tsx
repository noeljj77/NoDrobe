import { useMemo } from 'react'
import { Link } from 'react-router'
import { BarChart3, Camera, Heart, Layers, Plus, Settings, Smartphone, SwatchBook, WashingMachine } from 'lucide-react'
import { ButtonLink, EmptyState, IconLink, ListGroup, ListRowLink, SectionHeader, Skeleton } from '@/components/common'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { useClothingItems } from '@/features/clothing/hooks'
import type { ClothingItem } from '@/features/clothing/types'
import { computeOverview, notWornLately, recentlyAdded, recentlyWorn, restingFor } from '@/features/home/overview'
import { format } from 'date-fns'
import { useOutfitCount } from '@/features/home/useOutfitCount'
import { useItemMap, useRecentlyWornOutfits } from '@/features/outfits/hooks'
import { outfitPieces } from '@/features/outfits/builder'
import type { OutfitWithItems } from '@/features/outfits/types'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { TodayCard } from '@/components/discover/TodayCard'
import { ComingUp } from '@/components/calendar/ComingUp'
import { LaundryReminderBanner } from '@/components/laundry/LaundryReminderBanner'
import { BackupReminderBanner } from '@/components/layout/BackupReminderBanner'
import { useProfile } from '@/features/profile/useProfile'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatLongDate, getGreeting } from '@/utils/greeting'
import { isStandalone } from '@/utils/platform'

export function HomePage() {
  useDocumentTitle()
  const now = new Date()
  const installed = isStandalone()
  const { data: profile } = useProfile()
  const name = profile?.display_name?.split(' ')[0]
  const { data: items, isPending } = useClothingItems()
  const { data: outfitCount } = useOutfitCount()

  const all = useMemo(() => items ?? [], [items])
  const overview = useMemo(() => computeOverview(all), [all])
  const added = useMemo(() => recentlyAdded(all), [all])
  const worn = useMemo(() => recentlyWorn(all), [all])
  const resting = notWornLately(all, format(now, 'yyyy-MM-dd'), 60)
  const { data: wornOutfits } = useRecentlyWornOutfits()
  const { map: itemMap } = useItemMap()

  return (
    <div className="px-5 pb-6 lg:px-10">
      <div className="-mx-2 flex h-14 items-center justify-between lg:mt-6">
        <span className="px-2 font-brand text-xl tracking-[-0.01em]">NoDrobe</span>
        <IconLink to="/settings" label="Settings">
          <Settings className="size-[22px]" strokeWidth={1.5} />
        </IconLink>
      </div>

      <header className="mt-3 mb-7 animate-fade-in">
        <p className="text-sm text-muted">{formatLongDate(now)}</p>
        <h1 className="mt-1 font-display text-[34px] leading-[1.12] tracking-[-0.01em]">
          {getGreeting(now)}
          {name && ','}
          {name && <span className="block">{name}</span>}
        </h1>
      </header>

      {isPending ? (
        <Skeleton className="mb-10 h-28 rounded-[var(--radius-photo)]" />
      ) : all.length === 0 ? (
        <section className="mb-10">
          <EmptyState
            icon={<SwatchBook />}
            title="It starts with one photo"
            description="Photograph a piece of clothing and NoDrobe keeps it here, ready to pair with everything else you own."
            action={<ButtonLink to="/wardrobe/new" icon={<Camera className="size-4" />}>Add your first piece</ButtonLink>}
          />
        </section>
      ) : (
        <>
          <LaundryReminderBanner />
          <BackupReminderBanner />
          <TodayCard />
          <QuickActions />
          <ComingUp />

          <ItemStrip title="Recently added" items={added} action={{ label: 'See all', to: '/wardrobe' }} />
          {wornOutfits.length > 0 ? (
            <OutfitStrip title="Recently worn" outfits={wornOutfits} items={itemMap} />
          ) : worn.length > 0 && (
            <ItemStrip
              title="Recently worn"
              items={worn}
              action={{ label: 'See all', to: '/wardrobe?sort=recently-worn' }}
            />
          )}

          {resting.length > 0 && (
            <ItemStrip
              title="Not worn lately"
              items={resting.slice(0, 8).map((p) => p.item)}
              caption={(item) => restingFor(resting.find((p) => p.item === item)!.days)}
              action={{ label: 'See all', to: '/not-worn' }}
            />
          )}

          <section className="mb-10" aria-label="Wardrobe overview">
            <Link to="/wardrobe" className="block rounded-[20px] bg-field p-5 active:opacity-70">
              <p className="flex items-baseline gap-2">
                <span className="font-display text-[3.25rem] leading-none tracking-[-0.03em]">{overview.total}</span>
                <span className="text-[15px] text-muted">{overview.total === 1 ? 'piece' : 'pieces'} in your wardrobe</span>
              </p>
              <dl className="mt-5 grid grid-cols-4 gap-2 border-t border-line pt-4">
                <Figure label="Outfits" value={outfitCount} />
                <Figure label="Favourites" value={overview.favourites} />
                <Figure label="Clean" value={overview.clean} dot="bg-clean" />
                <Figure label="Laundry" value={overview.inLaundry} dot="bg-laundry" />
              </dl>
            </Link>
          </section>
        </>
      )}

      <ListGroup title="More">
        <ListRowLink to="/statistics" icon={<BarChart3 />} color="bg-[#5856d6]" label="Statistics" description="What you wear and what you don't" />
        {all.length === 0 && !isPending && <ListRowLink to="/wishlist" icon={<Heart />} color="bg-[#ff375f]" label="Wishlist" description="Things you'd like to buy" />}
        {!installed && (
          <ListRowLink to="/install" icon={<Smartphone />} color="bg-[#007aff]" label="Install on iPhone" description="Add NoDrobe to your Home Screen" />
        )}
      </ListGroup>
    </div>
  )
}

function Figure({ label, value, dot }: { label: string; value: number | undefined; dot?: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[12px] text-muted">
        {dot && <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />}
        {label}
      </dt>
      <dd className="mt-0.5 text-lg tabular-nums">{value ?? '–'}</dd>
    </div>
  )
}

function ItemStrip({
  title,
  items,
  action,
  caption,
}: {
  title: string
  items: ClothingItem[]
  action?: { label: string; to: string }
  caption?: (item: ClothingItem) => string
}) {
  return (
    <section className="mb-10">
      <SectionHeader title={title} action={action} />
      <ul className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 lg:-mx-10 lg:px-10">
        {items.map((item) => (
          <li key={item.id} className="w-28 shrink-0">
            <Link to={`/wardrobe/${item.id}`} className="block active:opacity-80">
              <ItemPhoto path={item.thumbnail_path} alt={item.name} className="aspect-[4/5] rounded-xl" />
              <p className="mt-1.5 truncate text-[13px]">{item.name}</p>
              {caption && <p className="truncate text-[12px] text-muted">{caption(item)}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function OutfitStrip({ title, outfits, items }: { title: string; outfits: OutfitWithItems[]; items: ReadonlyMap<string, ClothingItem> }) {
  return (
    <section className="mb-10">
      <SectionHeader title={title} action={{ label: 'All outfits', to: '/outfits' }} />
      <ul className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 lg:-mx-10 lg:px-10">
        {outfits.map((o) => (
          <li key={o.id} className="w-36 shrink-0">
            <Link to={`/outfits/${o.id}`} className="block active:opacity-80">
              <OutfitCollage pieces={outfitPieces(o, items)} label={o.name} className="aspect-square rounded-xl" />
              <p className="mt-1.5 truncate text-[13px]">{o.name}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const ACTIONS = [
  { to: '/wardrobe/new', icon: Plus, label: 'Add piece' },
  { to: '/outfits/new', icon: Layers, label: 'New outfit' },
  { to: '/laundry', icon: WashingMachine, label: 'Laundry' },
  { to: '/wishlist', icon: Heart, label: 'Wishlist' },
] as const

/** The things done most, one tap from Home. */
function QuickActions() {
  return (
    <nav aria-label="Quick actions" className="mb-10 grid grid-cols-4 gap-2">
      {ACTIONS.map(({ to, icon: Icon, label }) => (
        <Link key={to} to={to} className="flex flex-col items-center gap-1.5 rounded-[20px] bg-field px-1 pt-3.5 pb-3 active:opacity-60">
          <Icon className="size-6 text-tint" strokeWidth={1.75} aria-hidden />
          <span className="text-[13px] leading-tight">{label}</span>
        </Link>
      ))}
    </nav>
  )
}
