import { useEffect, useMemo, useRef, useState } from 'react'
import { useToday } from '@/hooks/useToday'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Info, Layers, RefreshCw, Sparkles, X } from 'lucide-react'
import { BottomSheet, Button, EmptyState, TextArea, TextField } from '@/components/common'
import { OutfitPickerSheet } from '@/components/calendar/OutfitPickerSheet'
import { DraftRestoredNotice, OfflineSaveHint } from '@/components/layout/DraftNotices'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { PageSkeleton } from '@/components/layout/PageSkeleton'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { SingleChips } from '@/components/outfits/SingleChips'
import { OCCASIONS } from '@/features/clothing/options'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { usePlan, usePlansBetween, useSavePlan } from '@/features/calendar/hooks'
import { dayPhrase, EMPTY_PLAN, findConflict, formatDayLabel, planTitle, planToValues, validatePlan, type PlanErrors } from '@/features/calendar/plans'
import type { PlanValues } from '@/features/calendar/types'
import { useDiscoverData, useLogRecommendation } from '@/features/discover/hooks'
import { outfitPieces, suggestOutfitName, uniqueOutfitName } from '@/features/outfits/builder'
import { useItemMap, useOutfits, useSaveOutfit } from '@/features/outfits/hooks'
import { EMPTY_OUTFIT_FORM } from '@/features/outfits/schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'
import { useRestorableDraft } from '@/hooks/useFormDraft'
import { markScreen } from '@/utils/currentScreen'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { newSeed, recommend, type Recommendation } from '@/services/recommendation'

/** /calendar/plan?date=&outfit= (new) and /calendar/plans/:id/edit */
export function PlanPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const plan = usePlan(id)
  useDocumentTitle(id ? 'Edit plan' : 'Plan an outfit')
  // Unsaved input is kept on the phone until saved or cancelled.
  const draft = useRestorableDraft<PlanValues>(id ? `plan:${id}` : 'plan:new')

  if ((id && plan.isPending) || !draft.ready) return <PageSkeleton />
  if (id && !plan.data) {
    return (
      <FocusScreen title="Edit plan" onClose={() => navigate('/calendar')}>
        <EmptyState title="Plan not found" description="It may have been removed." />
      </FocusScreen>
    )
  }
  const date = params.get('date')
  const initial: PlanValues = plan.data
    ? planToValues(plan.data)
    : { ...EMPTY_PLAN, date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : toDateKey(new Date()), outfitId: params.get('outfit') }
  return <PlanForm key={draft.restored ? 'draft' : 'saved'} planId={id ?? null} initial={initial} draft={draft} />
}

function PlanForm({ planId, initial, draft }: { planId: string | null; initial: PlanValues; draft: ReturnType<typeof useRestorableDraft<PlanValues>> }) {
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const today = useToday()
  const [values, setValues] = useState(draft.values ?? initial)
  const { save: saveDraft } = draft
  useEffect(() => {
    if (JSON.stringify(values) !== JSON.stringify(initial)) saveDraft({ values })
  }, [values, initial, saveDraft])
  const [generated, setGenerated] = useState<Recommendation | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [picker, setPicker] = useState(false)
  const [generator, setGenerator] = useState(false)
  // The buttons that opened the sheet are gone once an outfit is chosen: carry on from the outfit instead.
  const changeButton = useRef<HTMLButtonElement>(null)
  const chosen = useRef(false)
  useEffect(() => {
    if (!chosen.current || picker || generator) return
    chosen.current = false
    changeButton.current?.focus({ preventScroll: true })
  }, [picker, generator])
  const set = (patch: Partial<PlanValues>) => setValues((v) => ({ ...v, ...patch }))

  const outfits = useOutfits()
  const { map: items } = useItemMap()
  const outfit = values.outfitId ? outfits.data?.find((o) => o.id === values.outfitId) : undefined
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(values.date)
  const sameDay = usePlansBetween(validDate ? values.date : '0000-01-01', validDate ? values.date : '0000-01-01')
  const conflict = validDate ? findConflict(sameDay.data ?? [], { date: values.date, outfitId: generated ? null : values.outfitId, ignoreId: planId }) : null

  const savePlan = useSavePlan()
  const saveOutfit = useSaveOutfit()
  const log = useLogRecommendation()
  const errors: PlanErrors = validatePlan({ ...values, outfitId: generated ? 'new' : values.outfitId })
  const shown = submitted ? errors : {}
  const busy = savePlan.isPending || saveOutfit.isPending
  const goBack = useGoBack(`/calendar?date=${initial.date}`)
  const dirty = JSON.stringify(values) !== JSON.stringify(initial) || !!generated

  const close = () => {
    void draft.clear()
    goBack()
  }

  async function submit() {
    setSubmitted(true)
    if (Object.keys(errors).length || conflict?.kind === 'duplicate') return
    const stillHere = markScreen()
    try {
      let outfitId = values.outfitId
      if (generated) {
        const palette = [...new Set(generated.pieces.map((p) => p.item.primary_colour).filter((c): c is string => !!c))]
        const name = uniqueOutfitName(values.eventName.trim() || suggestOutfitName(palette, values.occasion), (outfits.data ?? []).map((o) => o.name))
        const saved = await saveOutfit.mutateAsync({
          id: null,
          values: { ...EMPTY_OUTFIT_FORM, name, occasion: values.occasion },
          selection: generated.pieces.map((p) => ({ itemId: p.item.id, role: p.role })),
        })
        outfitId = saved.id
        // If saving the plan fails, trying again uses this outfit instead of making another.
        setGenerated(null)
        set({ outfitId })
      }
      await savePlan.mutateAsync({ id: planId, values: { ...values, outfitId } })
      await draft.clear()
      toast.success(planId ? 'Plan updated' : `Planned ${dayPhrase(values.date, today)}`)
      if (stillHere()) navigate(`/calendar?date=${values.date}`, { replace: true })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save this plan")
    }
  }

  return (
    <FocusScreen
      title={planId ? 'Edit plan' : 'Plan an outfit'}
      closeLabel="Cancel"
      onClose={() => {
        if (!dirty || window.confirm('Discard this plan?')) close()
      }}
      footer={
        <>
          <OfflineSaveHint />
          <Button fullWidth size="lg" loading={busy} disabled={conflict?.kind === 'duplicate' || !online} onClick={() => void submit()}>
            {!online ? 'Connect to save' : planId ? 'Save changes' : 'Save plan'}
          </Button>
        </>
      }
    >
      {draft.restored && <DraftRestoredNotice onStartOver={() => { draft.startOver(); setValues(initial) }} />}
      <form
        id="plan-form"
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <TextField
          label="Date"
          type="date"
          value={values.date}
          onChange={(e) => set({ date: e.target.value })}
          error={shown.date}
          hint={validDate ? formatDayLabel(values.date, today) : undefined}
        />

        <section aria-labelledby="plan-outfit">
          <h2 id="plan-outfit" className="mb-2 text-[15px] font-medium">Outfit</h2>
          {generated || outfit ? (
            <div className="flex items-center gap-3 rounded-2xl bg-field p-3">
              <OutfitCollage
                pieces={generated ? generated.pieces.map((p) => p.item) : outfitPieces(outfit!, items)}
                label=""
                className="size-20 shrink-0 rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[15px]">{generated ? generated.title : outfit!.name}</p>
                {generated && <p className="mt-0.5 text-[13px] text-muted">New outfit, saved with the plan</p>}
                <button ref={changeButton} type="button" className="mt-1 text-sm underline underline-offset-4" onClick={() => (generated ? setGenerator(true) : setPicker(true))}>
                  Change
                </button>
              </div>
              <button
                type="button"
                aria-label="Remove outfit from plan"
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:bg-well"
                onClick={() => {
                  setGenerated(null)
                  set({ outfitId: null })
                }}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ) : values.outfitId ? (
            <div className="flex items-center justify-between rounded-2xl border border-line p-4 text-[15px] text-muted">
              {outfits.isPending ? 'Loading outfit…' : 'This outfit was deleted.'}
              {!outfits.isPending && (
                <button type="button" className="text-sm text-text underline underline-offset-4" onClick={() => set({ outfitId: null })}>
                  Choose another
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 [&>*]:px-2">
              <Button variant="secondary" icon={<Layers className="size-4" />} onClick={() => setPicker(true)} disabled={!outfits.data?.length}>
                Choose outfit
              </Button>
              <Button variant="secondary" icon={<Sparkles className="size-4" />} onClick={() => setGenerator(true)}>
                Generate one
              </Button>
            </div>
          )}
          {shown.plan && <p className="mt-2 text-[13px] text-danger">{shown.plan}</p>}
          {conflict?.kind === 'duplicate' && (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              This outfit is already planned {dayPhrase(values.date, today)}.
            </p>
          )}
          {conflict?.kind === 'busy' && (
            <p className="mt-2 flex gap-1.5 text-[13px] text-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Also planned that day: {conflict.plans.map((p) => planTitle(p, outfits.data?.find((o) => o.id === p.outfit_id))).join(', ')}.
            </p>
          )}
        </section>

        <TextField label="Event" hint="Optional" placeholder="e.g. College, Dinner, Sara's wedding" value={values.eventName} onChange={(e) => set({ eventName: e.target.value })} error={shown.eventName} maxLength={90} />
        <SingleChips label="Occasion" options={OCCASIONS} value={values.occasion} onChange={(occasion) => set({ occasion })} />
        <TextArea label="Notes" hint="Optional" value={values.notes} onChange={(e) => set({ notes: e.target.value })} error={shown.notes} />
      </form>

      <OutfitPickerSheet
        open={picker}
        onClose={() => setPicker(false)}
        title="Choose an outfit"
        outfits={outfits.data ?? []}
        items={items}
        selectedId={values.outfitId}
        onPick={(o) => {
          setGenerated(null)
          set({ outfitId: o.id, occasion: values.occasion || o.occasion || '' })
          chosen.current = true
          setPicker(false)
        }}
      />
      <GenerateSheet
        open={generator}
        onClose={() => setGenerator(false)}
        occasion={values.occasion}
        onUse={(rec) => {
          setGenerated(rec)
          set({ outfitId: null })
          chosen.current = true
          setGenerator(false)
          log.mutate({ key: rec.key, itemIds: rec.pieces.map((p) => p.item.id), mode: values.occasion ? 'occasion' : 'random', score: rec.score })
        }}
      />
    </FocusScreen>
  )
}

/** Suggest a new outfit for the plan (uses the Discover engine, for the chosen occasion). */
function GenerateSheet({ open, onClose, occasion, onUse }: { open: boolean; onClose: () => void; occasion: string; onUse: (rec: Recommendation) => void }) {
  const data = useDiscoverData()
  const [seed, setSeed] = useState(newSeed)
  const [shown, setShown] = useState<string[]>([])
  const result = useMemo(
    () =>
      open && !data.isPending
        ? recommend({ candidates: data.candidates, prefs: { occasion: occasion || null }, history: data.history, today: toDateKey(new Date()), seed, exclude: new Set(shown) })
        : null,
    // `shown` is intentionally read only when the seed changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, data.isPending, data.candidates, occasion, seed],
  )
  const rec = result?.ok ? result.recommendation : null

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={occasion ? `An outfit for ${OCCASIONS.find((o) => o.value === occasion)?.label.toLowerCase()}` : 'A new outfit'}
      footer={
        rec && (
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button
              variant="secondary"
              icon={<RefreshCw className="size-4" />}
              onClick={() => {
                setShown((s) => [...s, rec.key])
                setSeed(newSeed())
              }}
            >
              Another
            </Button>
            <Button onClick={() => onUse(rec)}>Use this outfit</Button>
          </div>
        )
      }
    >
      {!result ? (
        <p className="py-8 text-center text-sm text-muted">Loading your wardrobe…</p>
      ) : !result.ok ? (
        <p className="py-6 text-center text-[15px]">{result.message}</p>
      ) : (
        <div>
          <OutfitCollage pieces={result.recommendation.pieces.map((p) => p.item)} max={6} label={result.recommendation.title} className="aspect-[4/3] rounded-2xl" />
          <p className="mt-3 text-[15px] font-medium">{result.recommendation.title}</p>
          <p className="mt-1 text-[13px] text-muted">{result.recommendation.summary}</p>
          {result.recommendation.notes.map((n) => (
            <p key={n} className="mt-1 text-[13px] text-muted">{n}</p>
          ))}
        </div>
      )}
    </BottomSheet>
  )
}
