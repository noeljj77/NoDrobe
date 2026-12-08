/** Time-of-day greeting for the Home screen. Pure so it can be unit tested. */
export function getGreeting(date: Date = new Date()): string {
  const h = date.getHours()
  if (h >= 5 && h < 12) return 'Good morning'
  if (h >= 12 && h < 17) return 'Good afternoon'
  return 'Good evening'
}

/** e.g. "Tuesday, 8 December" */
export function formatLongDate(date: Date = new Date(), locale = 'en-GB'): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
}
