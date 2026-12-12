import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BarChart3, Camera, Heart, Layers, Settings, Smartphone, Sparkles, SwatchBook, WashingMachine } from 'lucide-react'
import { ButtonLink, EmptyState, IconLink, ListGroup, ListRowLink, SectionHeader, Skeleton } from '@/components/common'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { useClothingItems } from '@/features/clothing/hooks'
import type { ClothingItem } from '@/features/clothing/types'
import { computeOverview, recentlyAdded, recentlyWorn } from '@/features/home/overview'
import { useOutfitCount } from '@/features/home/useOutfitCount'
import { useItemMap, useRecentlyWornOutfits } from '@/features/outfits/hooks'
import { outfitPieces } from '@/features/outfits/builder'
import type { OutfitWithItems } from '@/features/outfits/types'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { TodayCard } from '@/components/discover/TodayCard'
import { ComingUp } from '@/components/calendar/ComingUp'
import { LaundryReminderBanner } from '@/components/laundry/LaundryReminderBanner'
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
          <TodayCard />
          <ComingUp />

          <section className="mb-10" aria-label="Wardrobe overview">
            <Link to="/wardrobe" className="block rounded-[var(--radius-photo)] bg-field p-5 active:bg-well">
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
        </>
      )}

      <section className="mb-10" aria-label="Quick actions">
        <SectionHeader title="Quick actions" />
        <div className="grid grid-cols-2 gap-3">
          <QuickAction to="/wardrobe/new" icon={<Camera />} label="Add clothing" />
          <QuickAction to="/outfits/new" icon={<Layers />} label="Create outfit" />
          <QuickAction to="/discover" icon={<Sparkles />} label="Generate outfit" />
          <QuickAction to="/wishlist" icon={<Heart />} label="Wishlist" />
        </div>
      </section>

      <ListGroup title="More">
        <ListRowLink to="/statistics" icon={<BarChart3 />} color="bg-[#5856d6]" label="Statistics" description="What you wear and what you don't" />
          <ListRowLink to="/laundry" icon={<WashingMachine />} color="bg-[#30b0c7]" label="Laundry" description={overview.inLaundry ? `${overview.inLaundry} in the laundry` : 'Worn pieces and washing'} />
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

function ItemStrip({ title, items, action }: { title: string; items: ClothingItem[]; action?: { label: string; to: string } }) {
  return (
    <section className="mb-10">
      <SectionHeader title={title} action={action} />
      <ul className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 lg:-mx-10 lg:px-10">
        {items.map((item) => (
          <li key={item.id} className="w-28 shrink-0">
            <Link to={`/wardrobe/${item.id}`} className="block active:opacity-80">
              <ItemPhoto path={item.thumbnail_path} alt={item.name} className="aspect-[4/5] rounded-xl" />
              <p className="mt-1.5 truncate text-[13px]">{item.name}</p>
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

function QuickAction({ to, icon, label }: { to: string; icon: ReactNode; label: string }) {
  return (
    <Link
      to={to}
      className="flex h-14 items-center gap-2.5 rounded-[var(--radius-photo)] bg-field px-3.5 text-[15px] whitespace-nowrap active:bg-well [&_svg]:size-5 [&_svg]:stroke-[1.5]"
    >
      <span className="text-tint">{icon}</span>
      {label}
    </Link>
  )
}
