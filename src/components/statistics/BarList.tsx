import type { ReactNode } from 'react'

export interface BarRow {
  key: string
  label: string
  value: number
  /** Shown instead of the raw value, e.g. "38%" or "12 pieces". */
  display?: string
  /** Small marker before the label (a colour swatch). */
  marker?: ReactNode
}

/**
 * Horizontal bars for a short list (categories, colours). One series in ink;
 * every row names itself and states its value in text, so the bars are only a visual aid.
 */
export function BarList({ rows, label }: { rows: BarRow[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]">
            <span className="flex min-w-0 items-center gap-2">
              {r.marker}
              <span className="truncate">{r.label}</span>
            </span>
            <span className="shrink-0 text-muted tabular-nums">{r.display ?? r.value}</span>
          </div>
          <div className="h-2 rounded-full bg-well" aria-hidden>
            <div className="h-2 rounded-full bg-ink" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value ? 4 : 0 }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
