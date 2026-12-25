/**
 * Read a typed price. Commas may group digits (1,499 or 1,50,000) or stand for the decimal
 * point (1499,50), as some keyboards offer. Null if it isn't a price: a comma is never just
 * dropped, which would make 1499,50 a hundred times bigger.
 */
export function parsePrice(typed: string): number | null {
  let v = typed.trim()
  if (/^\d+,\d{1,2}$/.test(v)) v = v.replace(',', '.')
  else if (/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(v)) v = v.replace(/,/g, '')
  return /^\d{1,10}(\.\d{1,2})?$/.test(v) ? Number(v) : null
}
