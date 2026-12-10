import { PRIMARY_NAV } from '@/constants/navigation'

export type NavDirection = 'push' | 'pop' | 'tab'

const TAB_ROOTS = new Set(PRIMARY_NAV.map((n) => n.to))

function tabOf(path: string) {
  if (path === '/') return '/'
  return PRIMARY_NAV.find((n) => n.to !== '/' && (path === n.to || path.startsWith(`${n.to}/`)))?.to ?? null
}

/**
 * How a screen change should move, iOS style: deeper screens slide in from the right ("push"),
 * going back up slides them away ("pop"), and switching tabs (or replacing a screen) cross-fades.
 */
export function navDirection(from: string, to: string, replace = false): NavDirection {
  const a = from.replace(/\/+$/, '') || '/'
  const b = to.replace(/\/+$/, '') || '/'
  if (replace || a === b) return 'tab'
  if (TAB_ROOTS.has(b) && tabOf(a) !== b) return 'tab'
  if (a !== '/' && (b === '/' ? false : a.startsWith(`${b}/`))) return 'pop'
  if (TAB_ROOTS.has(b) && tabOf(a) === b) return 'pop'
  return 'push'
}

function setDirection(direction: NavDirection) {
  document.documentElement.dataset.nav = direction
}

interface NavigatingRouter {
  navigate: (...args: never[]) => Promise<void>
  state: { location: { pathname: string } }
}

/**
 * Turns on view transitions for every in-app navigation and records which way it goes, so the CSS
 * in styles/index.css can slide or fade. Browsers without the View Transitions API, and people who
 * prefer reduced motion, simply get the instant change.
 */
export function installNavTransitions(router: NavigatingRouter) {
  if (typeof document === 'undefined' || !('startViewTransition' in document)) return
  // Playwright's WebKit build for Windows crashes on view transitions; automated runs skip them.
  if (navigator.webdriver) return
  type Navigate = (to: unknown, opts?: { replace?: boolean; viewTransition?: boolean }) => Promise<void>
  const original = router.navigate.bind(router) as unknown as Navigate
  const navigate: Navigate = (to, opts) => {
    if (typeof to === 'number') {
      setDirection(to < 0 ? 'pop' : 'push')
      return original(to, opts)
    }
    const target =
      typeof to === 'string' ? new URL(to, window.location.origin + router.state.location.pathname + '/').pathname : (to as { pathname?: string })?.pathname
    // Redirects (replace) change instantly: they can wait on sign-in checks and lazy screens,
    // which would hold a transition past the browser's time limit.
    if (opts?.replace) return original(to, opts)
    setDirection(navDirection(router.state.location.pathname, target ?? router.state.location.pathname))
    return original(to, { viewTransition: true, ...opts })
  }
  ;(router as unknown as { navigate: Navigate }).navigate = navigate
  // Browser back/forward buttons and gestures.
  window.addEventListener('popstate', () => setDirection(navDirection(router.state.location.pathname, window.location.pathname)))
}
