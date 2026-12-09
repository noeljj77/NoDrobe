import type { MonthBucket } from '@/features/statistics/usage'

const monthName = (m: string, style: 'short' | 'long') =>
  new Intl.DateTimeFormat('en-GB', { month: style, year: style === 'long' ? 'numeric' : undefined, timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))

/** Days with something logged, per month. One series, labelled directly; a table for screen readers. */
export function MonthlyBars({ months }: { months: MonthBucket[] }) {
  const max = Math.max(1, ...months.map((m) => m.days))
  return (
    <figure>
      <div className="flex h-36 items-end gap-1.5" aria-hidden>
        {months.map((m) => (
          <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            <span className="mb-1 text-[11px] text-muted tabular-nums">{m.days || ''}</span>
            <div className="w-full max-w-7 rounded-t-[4px] bg-ink" style={{ height: `${(m.days / max) * 100}%`, minHeight: m.days ? 3 : 0 }} />
            <div className="h-px w-full bg-line" />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5" aria-hidden>
        {months.map((m) => (
          <span key={m.month} className="min-w-0 flex-1 truncate text-center text-[11px] text-muted">
            {months.length > 8 ? monthName(m.month, 'short').slice(0, 1) : monthName(m.month, 'short')}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Days with clothes logged, per month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Days logged</th>
            <th scope="col">Pieces worn</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}>
              <th scope="row">{monthName(m.month, 'long')}</th>
              <td>{m.days}</td>
              <td>{m.wears}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
