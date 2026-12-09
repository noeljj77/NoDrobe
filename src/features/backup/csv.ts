/**
 * CSV for spreadsheets (Numbers, Excel, Google Sheets): comma separated,
 * quoted where needed, with a BOM so accents and ₹ open correctly.
 */
export type CsvValue = string | number | boolean | null | undefined | readonly string[]

export interface CsvColumn<T> {
  header: string
  value: (row: T) => CsvValue
}

function cell(value: CsvValue): string {
  if (value === null || value === undefined) return ''
  let s = Array.isArray(value) ? value.join('; ') : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)
  // A cell starting like a formula would run in a spreadsheet: show it as text.
  if (/^[=+\-@\t\r]/.test(s) && typeof value === 'string') s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const lines = [columns.map((c) => cell(c.header)), ...rows.map((row) => columns.map((c) => cell(c.value(row))))]
  return '\uFEFF' + lines.map((l) => l.join(',')).join('\r\n') + '\r\n'
}
