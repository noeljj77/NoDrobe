/** Platform detection used by the install guide. Pure functions take the UA for testability. */

export function isIOS(ua: string = navigator.userAgent, maxTouchPoints = navigator.maxTouchPoints): boolean {
  // iPadOS 13+ reports itself as Mac; touch points distinguish it.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
}

/** Third-party iOS browsers (Chrome, Firefox, Edge, Opera, Google app) identify themselves in the UA. */
export function isIOSNonSafari(ua: string = navigator.userAgent): boolean {
  return /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua)
}

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches
}
