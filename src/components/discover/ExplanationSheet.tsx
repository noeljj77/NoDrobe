import { Check, Info } from 'lucide-react'
import { BottomSheet } from '@/components/common'
import type { Recommendation, Weights } from '@/services/recommendation/engine'

const LABELS: Record<keyof Weights, string> = {
  occasion: 'Suits the occasion',
  colour: 'Colours work together',
  style: 'Style',
  category: 'Pieces match in dressiness',
  variety: 'Not worn or suggested lately',
  weather: 'Right for the weather',
}
const ORDER: (keyof Weights)[] = ['occasion', 'weather', 'colour', 'style', 'category', 'variety']

export function ExplanationSheet({ open, onClose, rec }: { open: boolean; onClose: () => void; rec: Recommendation }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Why this outfit?">
      <p className="text-[15px] leading-relaxed">{rec.summary}</p>

      <ul className="mt-5 space-y-2.5">
        {rec.reasons.map((r) => (
          <li key={r} className="flex gap-2.5 text-[15px]">
            <Check className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
            {r}
          </li>
        ))}
        {rec.notes.map((n) => (
          <li key={n} className="flex gap-2.5 text-[15px] text-muted">
            <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            {n}
          </li>
        ))}
      </ul>

      <h3 className="mt-7 mb-3 text-[15px] font-medium">
        Score <span className="font-normal text-muted">{rec.score} / 100</span>
      </h3>
      <dl className="space-y-3">
        {ORDER.filter((k) => rec.breakdown[k] !== undefined).map((k) => {
          const pct = Math.round((rec.breakdown[k] ?? 0) * 100)
          return (
            <div key={k}>
              <div className="flex justify-between text-[13px]">
                <dt>{k === 'style' && !rec.reasons.some((r) => r.includes('feel')) ? 'Consistent style' : LABELS[k]}</dt>
                <dd className="text-muted tabular-nums">{pct}%</dd>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-well" aria-hidden>
                <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })}
      </dl>
      <p className="mt-5 text-[13px] text-muted">
        NoDrobe scores outfits with fixed rules about colour, dressiness, occasion, style, weather and what you wore recently. Nothing is sent to an AI service.
      </p>
    </BottomSheet>
  )
}
