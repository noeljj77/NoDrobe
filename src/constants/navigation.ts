import { CalendarDays, Compass, House, Layers, Shirt, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Match nested routes (e.g. /wardrobe/:id) as active. */
  end?: boolean
}

export const PRIMARY_NAV: readonly NavItem[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/wardrobe', label: 'Wardrobe', icon: Shirt },
  { to: '/outfits', label: 'Outfits', icon: Layers },
  { to: '/discover', label: 'Discover', icon: Compass },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
]
