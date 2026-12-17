import { createBrowserRouter } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { FocusLayout } from '@/components/layout/FocusLayout'
import { RedirectIfSignedIn, RequireAuth } from '@/components/layout/AuthGuards'
import { RouteError } from '@/components/layout/RouteError'
import { installNavTransitions } from './navTransitions'

/**
 * Routes are code-split: each page module loads on first visit and is
 * precached by the service worker for offline launches.
 *
 *   AuthLayout (no tab bar)
 *     ├─ RedirectIfSignedIn → /sign-in, /create-account, /forgot-password
 *     ├─ /update-password   (reached from the reset email; has a recovery session)
 *     └─ /install           (useful before signing in)
 *   RequireAuth → AppShell (tab bar) → the app
 */
export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          {
            element: <RedirectIfSignedIn />,
            children: [
              { path: 'sign-in', lazy: () => import('@/pages/Auth/SignInPage').then((m) => ({ Component: m.SignInPage })) },
              { path: 'create-account', lazy: () => import('@/pages/Auth/CreateAccountPage').then((m) => ({ Component: m.CreateAccountPage })) },
              { path: 'forgot-password', lazy: () => import('@/pages/Auth/ForgotPasswordPage').then((m) => ({ Component: m.ForgotPasswordPage })) },
            ],
          },
          { path: 'update-password', lazy: () => import('@/pages/Auth/UpdatePasswordPage').then((m) => ({ Component: m.UpdatePasswordPage })) },
          { path: 'install', lazy: () => import('@/pages/Install/InstallPage').then((m) => ({ Component: m.InstallPage })) },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <FocusLayout />,
            children: [
              { path: 'wardrobe/batch', lazy: () => import('@/pages/Wardrobe/BatchAddPage').then((m) => ({ Component: m.BatchAddPage })) },
              { path: 'wardrobe/new', lazy: () => import('@/pages/Wardrobe/AddItemPage').then((m) => ({ Component: m.AddItemPage })) },
              { path: 'wardrobe/:id/edit', lazy: () => import('@/pages/Wardrobe/EditItemPage').then((m) => ({ Component: m.EditItemPage })) },
              { path: 'outfits/new', lazy: () => import('@/pages/OutfitStudio/OutfitBuilderPage').then((m) => ({ Component: m.OutfitBuilderPage })) },
              { path: 'outfits/:id/edit', lazy: () => import('@/pages/OutfitStudio/OutfitBuilderPage').then((m) => ({ Component: m.OutfitBuilderPage })) },
              { path: 'calendar/plan', lazy: () => import('@/pages/Calendar/PlanPage').then((m) => ({ Component: m.PlanPage })) },
              { path: 'wishlist/new', lazy: () => import('@/pages/Wishlist/WishlistFormPage').then((m) => ({ Component: m.WishlistFormPage })) },
              { path: 'wishlist/:id/edit', lazy: () => import('@/pages/Wishlist/WishlistFormPage').then((m) => ({ Component: m.WishlistFormPage })) },
              { path: 'calendar/plans/:id/edit', lazy: () => import('@/pages/Calendar/PlanPage').then((m) => ({ Component: m.PlanPage })) },
            ],
          },
          {
            element: <AppShell />,
            children: [
              { index: true, lazy: () => import('@/pages/Home/HomePage').then((m) => ({ Component: m.HomePage })) },
              { path: 'wardrobe', lazy: () => import('@/pages/Wardrobe/WardrobePage').then((m) => ({ Component: m.WardrobePage })) },
              { path: 'trip', lazy: () => import('@/pages/Trip/TripPage').then((m) => ({ Component: m.TripPage })) },
              { path: 'not-worn', lazy: () => import('@/pages/Wardrobe/NotWornPage').then((m) => ({ Component: m.NotWornPage })) },
              { path: 'wardrobe/:id', lazy: () => import('@/pages/Wardrobe/ItemDetailPage').then((m) => ({ Component: m.ItemDetailPage })) },
              { path: 'outfits', lazy: () => import('@/pages/OutfitStudio/OutfitsPage').then((m) => ({ Component: m.OutfitsPage })) },
              { path: 'outfits/:id', lazy: () => import('@/pages/OutfitStudio/OutfitDetailPage').then((m) => ({ Component: m.OutfitDetailPage })) },
              { path: 'discover', lazy: () => import('@/pages/Discover/DiscoverPage').then((m) => ({ Component: m.DiscoverPage })) },
              { path: 'calendar', lazy: () => import('@/pages/Calendar/CalendarPage').then((m) => ({ Component: m.CalendarPage })) },
              { path: 'wishlist', lazy: () => import('@/pages/Wishlist/WishlistPage').then((m) => ({ Component: m.WishlistPage })) },
              { path: 'wishlist/:id', lazy: () => import('@/pages/Wishlist/WishlistItemPage').then((m) => ({ Component: m.WishlistItemPage })) },
              { path: 'laundry', lazy: () => import('@/pages/Laundry/LaundryPage').then((m) => ({ Component: m.LaundryPage })) },
              { path: 'statistics', lazy: () => import('@/pages/Statistics/StatisticsPage').then((m) => ({ Component: m.StatisticsPage })) },
              { path: 'settings', lazy: () => import('@/pages/Settings/SettingsPage').then((m) => ({ Component: m.SettingsPage })) },
              { path: 'settings/data', lazy: () => import('@/pages/Settings/DataSettingsPage').then((m) => ({ Component: m.DataSettingsPage })) },
              { path: 'settings/offline', lazy: () => import('@/pages/Settings/OfflineSettingsPage').then((m) => ({ Component: m.OfflineSettingsPage })) },
              { path: 'settings/problems', lazy: () => import('@/pages/Settings/ProblemReportsPage').then((m) => ({ Component: m.ProblemReportsPage })) },
              { path: 'settings/types', lazy: () => import('@/pages/Settings/ClothingTypesPage').then((m) => ({ Component: m.ClothingTypesPage })) },
              { path: '*', lazy: () => import('@/pages/NotFound/NotFoundPage').then((m) => ({ Component: m.NotFoundPage })) },
            ],
          },
        ],
      },
    ],
  },
])

installNavTransitions(router)

/** Load the tab screens quietly once the first one is up, so the first tap on a tab doesn't wait for code. */
export function preloadTabs() {
  void Promise.allSettled([
    import('@/pages/Home/HomePage'),
    import('@/pages/Wardrobe/WardrobePage'),
    import('@/pages/Wardrobe/ItemDetailPage'),
    import('@/pages/OutfitStudio/OutfitsPage'),
    import('@/pages/OutfitStudio/OutfitDetailPage'),
    import('@/pages/Discover/DiscoverPage'),
    import('@/pages/Calendar/CalendarPage'),
  ])
}
