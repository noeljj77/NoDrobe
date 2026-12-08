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
        'fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl backdrop-saturate-150',
        'pb-safe pl-safe pr-safe',
        'lg:inset-y-0 lg:right-auto lg:left-0 lg:w-24 lg:border-t-0 lg:border-r lg:pt-10 lg:pb-0',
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
                  'flex h-[3.4rem] flex-col items-center justify-center gap-[3px] transition-colors lg:h-16',
                  isActive ? 'text-ink' : 'text-muted active:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="size-[22px]" strokeWidth={isActive ? 1.9 : 1.5} aria-hidden />
                  <span className={cn('text-[10.5px] leading-none tracking-[0.01em]', isActive && 'font-semibold')}>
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
