import { createBrowserRouter } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { RouteError } from '@/components/layout/RouteError'

/**
 * Routes are code-split: each page module loads on first visit and is then
 * precached by the service worker for offline launches.
 */
export const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: () => import('@/pages/Home/HomePage').then((m) => ({ Component: m.HomePage })) },
      { path: 'wardrobe', lazy: () => import('@/pages/Wardrobe/WardrobePage').then((m) => ({ Component: m.WardrobePage })) },
      { path: 'outfits', lazy: () => import('@/pages/OutfitStudio/OutfitsPage').then((m) => ({ Component: m.OutfitsPage })) },
      { path: 'discover', lazy: () => import('@/pages/Discover/DiscoverPage').then((m) => ({ Component: m.DiscoverPage })) },
      { path: 'calendar', lazy: () => import('@/pages/Calendar/CalendarPage').then((m) => ({ Component: m.CalendarPage })) },
      { path: 'wishlist', lazy: () => import('@/pages/Wishlist/WishlistPage').then((m) => ({ Component: m.WishlistPage })) },
      { path: 'statistics', lazy: () => import('@/pages/Statistics/StatisticsPage').then((m) => ({ Component: m.StatisticsPage })) },
      { path: 'settings', lazy: () => import('@/pages/Settings/SettingsPage').then((m) => ({ Component: m.SettingsPage })) },
      { path: 'install', lazy: () => import('@/pages/Install/InstallPage').then((m) => ({ Component: m.InstallPage })) },
      { path: '*', lazy: () => import('@/pages/NotFound/NotFoundPage').then((m) => ({ Component: m.NotFoundPage })) },
    ],
  },
])
