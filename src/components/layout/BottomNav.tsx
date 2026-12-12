import { NavLink } from 'react-router'
import { PRIMARY_NAV } from '@/constants/navigation'
import { cn } from '@/utils/cn'

/**
 * Primary navigation. A floating tab bar on phones, as in current iOS (clear of the home
 * indicator), that becomes a slim left rail on large screens.
 */
export function BottomNav() {
  return (
    <nav
      aria-label="Primary"
      className={cn(
        'fixed inset-x-4 bottom-[max(calc(env(safe-area-inset-bottom)-8px),12px)] z-40 mx-auto max-w-md rounded-full bg-bar p-1 shadow-float backdrop-blur-xl backdrop-saturate-[1.8] [view-transition-name:tabbar]',
        'lg:inset-y-0 lg:right-auto lg:left-0 lg:mx-0 lg:w-24 lg:rounded-none lg:border-r-[0.5px] lg:border-line lg:p-2 lg:pt-10 lg:shadow-none',
      )}
    >
      <ul className="grid grid-cols-5 lg:flex lg:flex-col lg:gap-2">
        {PRIMARY_NAV.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex h-[54px] flex-col items-center justify-center gap-1 rounded-full transition-[color,background-color,transform] duration-200 active:scale-95 lg:h-16 lg:rounded-2xl',
                  isActive ? 'bg-fill text-tint' : 'text-text',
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
