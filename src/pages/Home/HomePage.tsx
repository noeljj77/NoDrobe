import { BarChart3, Heart, Settings, Smartphone, SwatchBook } from 'lucide-react'
import { EmptyState, IconLink, ListGroup, ListRowLink, SectionHeader } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatLongDate, getGreeting } from '@/utils/greeting'
import { isStandalone } from '@/utils/platform'
import { useProfile } from '@/features/profile/useProfile'

export function HomePage() {
  useDocumentTitle()
  const now = new Date()
  const installed = isStandalone()
  const { data: profile } = useProfile()
  const name = profile?.display_name?.split(' ')[0]

  return (
    <div className="px-5 lg:px-10">
      <div className="-mx-2 flex h-14 items-center justify-between lg:mt-6">
        <span className="px-2 font-display text-xl tracking-[-0.01em]">NoDrobe</span>
        <IconLink to="/settings" label="Settings">
          <Settings className="size-[22px]" strokeWidth={1.5} />
        </IconLink>
      </div>

      <header className="mt-6 mb-10 animate-fade-in">
        <p className="text-sm text-muted">{formatLongDate(now)}</p>
        <h1 className="mt-1 font-display text-[2.9rem] leading-[1.02] tracking-[-0.025em]">{getGreeting(now)}
          {name && ','}
          {name && <span className="block">{name}</span>}
        </h1>
      </header>

      <section className="mb-10">
        <SectionHeader title="Your wardrobe" />
        <EmptyState
          icon={<SwatchBook />}
          title="It starts with one photo"
          description="Photograph a piece of clothing and NoDrobe keeps it here, ready to pair with everything else you own."
        />
      </section>

      <ListGroup title="More">
        <ListRowLink to="/wishlist" icon={<Heart />} label="Wishlist" description="Clothes you plan to buy" />
        <ListRowLink to="/statistics" icon={<BarChart3 />} label="Statistics" description="What you wear and what you don't" />
        {!installed && (
          <ListRowLink to="/install" icon={<Smartphone />} label="Install on iPhone" description="Add NoDrobe to your Home Screen" />
        )}
      </ListGroup>
    </div>
  )
}
