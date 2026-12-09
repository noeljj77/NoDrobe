import { useMemo, useState } from 'react'
import { BottomSheet, Button } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import type { RecommendationRow } from '@/features/discover/api'
import { useClearRecommendationHistory, useRecommendationHistory } from '@/features/discover/hooks'
import { MODES } from '@/features/discover/params'
import type { Candidate } from '@/services/recommendation/engine'
import { relativeTime } from '@/utils/relativeTime'

interface Props {
  open: boolean
  onClose: () => void
  candidates: readonly Candidate[]
  onPick: (row: RecommendationRow, pieces: Candidate[]) => void
}

/** Recent suggestions, so a good idea from earlier isn't lost. */
export function HistorySheet({ open, onClose, candidates, onPick }: Props) {
  const { data, isPending, error } = useRecommendationHistory()
  const clear = useClearRecommendationHistory()
  const [confirming, setConfirming] = useState(false)
  const byId = useMemo(() => new Map(candidates.map((c) => [c.item.id, c])), [candidates])
  const rows = (data ?? []).slice(0, 30)

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        setConfirming(false)
        onClose()
      }}
      title="Recent suggestions"
      footer={
        rows.length > 0 && (
          <Button
            variant={confirming ? 'danger' : 'ghost'}
            fullWidth
            loading={clear.isPending}
            onClick={() => {
              if (!confirming) return setConfirming(true)
              clear.mutate(undefined, { onSettled: () => setConfirming(false) })
            }}
          >
            {confirming ? 'Tap again to clear history' : 'Clear history'}
          </Button>
        )
      }
    >
      {isPending ? (
        <p className="py-6 text-center text-sm text-muted">Loading…</p>
      ) : error ? (
        <p className="py-6 text-center text-sm text-muted">{error.message}</p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-[15px] text-muted">Suggestions you generate appear here. NoDrobe also uses them to avoid repeating itself.</p>
      ) : (
        <>
          <p className="mb-3 text-[13px] text-muted">Used to keep suggestions fresh. Clearing it lets old combinations come back.</p>
          <ul className="divide-y divide-line">
            {rows.map((row) => {
              const pieces = row.item_ids.map((id) => byId.get(id)).filter((c): c is Candidate => !!c)
              const complete = pieces.length === row.item_ids.length
              const mode = MODES.find((m) => m.value === row.recommendation_mode)?.label ?? row.recommendation_mode
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    disabled={!complete}
                    onClick={() => onPick(row, pieces)}
                    className="flex w-full items-center gap-3 py-2.5 text-left active:bg-well disabled:opacity-50"
                  >
                    <OutfitCollage pieces={pieces.map((p) => p.item)} label="" className="size-16 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[14px] leading-snug">{pieces.map((p) => p.item.name).join(' + ') || 'Deleted pieces'}</span>
                      <span className="mt-0.5 block text-[12px] text-muted">
                        {mode}
                        {row.score !== null && ` · ${Math.round(row.score)}%`} · {relativeTime(row.generated_at)}
                        {row.saved_outfit_id && ' · Saved'}
                        {!complete && ' · Some pieces were deleted'}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </BottomSheet>
  )
}
