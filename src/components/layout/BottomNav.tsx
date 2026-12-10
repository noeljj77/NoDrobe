import { NavLink } from 'react-router'
import { PRIMARY_NAV } from '@/constants/navigation'
import { cn } from '@/utils/cn'

/**
 * Primary navigation. A fixed tab bar on phones (respecting the home-indicator
 * safe area) that becomes a slim left rail on large screens.
 */
export function BottomNav() {
  return (
    <nav
      aria-label="Primary"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-line bg-bar backdrop-blur-xl backdrop-saturate-[1.8] [view-transition-name:tabbar]',
        'pb-safe pl-safe pr-safe',
        'lg:inset-y-0 lg:right-auto lg:left-0 lg:w-24 lg:border-t-0 lg:border-r-[0.5px] lg:pt-10 lg:pb-0',
      )}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5 lg:flex lg:max-w-none lg:flex-col lg:gap-2">
        {PRIMARY_NAV.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex h-[3.2rem] flex-col items-center justify-center gap-[3px] transition-[color,transform] duration-200 active:scale-90 lg:h-16',
                  isActive ? 'text-ink' : 'text-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="size-[24px]" strokeWidth={isActive ? 2.1 : 1.6} aria-hidden />
                  <span className={cn('text-[10px] leading-none font-medium tracking-[0.01em]', isActive && 'font-semibold')}>
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
