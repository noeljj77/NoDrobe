/** Default currency. A Settings preference arrives with Phase 9; formatting goes through here. */
export const DEFAULT_CURRENCY = 'INR'

export function formatPrice(amount: number | null | undefined, currency = DEFAULT_CURRENCY): string {
  if (amount === null || amount === undefined) return ''
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}

export function currencySymbol(currency = DEFAULT_CURRENCY): string {
  return (
    new Intl.NumberFormat('en-IN', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')
      ?.value ?? currency
  )
}
