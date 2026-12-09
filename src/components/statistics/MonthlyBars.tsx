const monthName = (m: string, style: 'short' | 'long') =>
  new Intl.DateTimeFormat('en-GB', { month: style, year: style === 'long' ? 'numeric' : undefined, timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))

interface MonthlyBarsProps {
  data: { month: string; value: number }[]
  /** Names the series for screen readers, e.g. "Days with clothes logged, per month". */
  caption: string
  /** Column heading for the value in the table. */
  valueLabel: string
}

/** One value per month as columns, each labelled directly; a table for screen readers. */
export function MonthlyBars({ data, caption, valueLabel }: MonthlyBarsProps) {
  const max = Math.max(1, ...data.map((m) => m.value))
  return (
    <figure>
      <div className="flex h-36 items-end gap-1.5" aria-hidden>
        {data.map((m) => (
          <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            <span className="mb-1 text-[11px] text-muted tabular-nums">{m.value || ''}</span>
            <div className="w-full max-w-7 rounded-t-[4px] bg-ink" style={{ height: `${(m.value / max) * 100}%`, minHeight: m.value ? 3 : 0 }} />
            <div className="h-px w-full bg-line" />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5" aria-hidden>
        {data.map((m) => (
          <span key={m.month} className="min-w-0 flex-1 truncate text-center text-[11px] text-muted">
            {data.length > 8 ? monthName(m.month, 'short').slice(0, 1) : monthName(m.month, 'short')}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((m) => (
            <tr key={m.month}>
              <th scope="row">{monthName(m.month, 'long')}</th>
              <td>{m.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
