import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Check, Compass, History, Luggage, Plus, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { Button, ButtonLink, Chip, ChipRow, EmptyState, IconButton, IconLink, PageHeader } from '@/components/common'
import { HistorySheet } from '@/components/discover/HistorySheet'
import { ColourPicker } from '@/components/wardrobe/ColourPicker'
import { OptionsSheet } from '@/components/discover/OptionsSheet'
import { ExplanationSheet } from '@/components/discover/ExplanationSheet'
import { SaveSuggestionSheet } from '@/components/discover/SaveSuggestionSheet'
import { SuggestionCard } from '@/components/discover/SuggestionCard'
import { PageSkeleton } from '@/components/layout/PageSkeleton'
import { OCCASIONS, STYLES } from '@/features/clothing/options'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { useDiscoverData, useLinkRecommendation, useLogRecommendation, useMarkItemsWorn } from '@/features/discover/hooks'
import { EMPTY_SESSION, SESSION_KEY, type DiscoverSession } from '@/features/discover/session'
import { choiceFromParams, choiceToParams, DEFAULT_OPTIONS, MODES, toPreferences, type DiscoverChoice, type DiscoverOptions } from '@/features/discover/params'
import { suggestOutfitName, uniqueOutfitName } from '@/features/outfits/builder'
import { useMarkOutfitWorn, useOutfits, useSaveOutfit } from '@/features/outfits/hooks'
import { EMPTY_OUTFIT_FORM } from '@/features/outfits/schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useStoredState } from '@/hooks/useStoredState'
import { comboKey, newSeed, recommend, replacePiece, evaluate, type EngineInput, type RecommendResult, type ReplaceTarget } from '@/services/recommendation'
import { HARMONIES } from '@/services/recommendation/colour'
import { WEATHER_OPTIONS } from '@/services/recommendation/weather'

export function DiscoverPage() {
  useDocumentTitle('Discover')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const choice = useMemo(() => choiceFromParams(params), [params])
  const [options, setOptions] = useStoredState<DiscoverOptions>('local', 'nodrobe.discover.options', DEFAULT_OPTIONS)
  const [session, setSession] = useStoredState<DiscoverSession>('session', SESSION_KEY, EMPTY_SESSION)
  const [explainOpen, setExplainOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [saveSheet, setSaveSheet] = useState({ open: false, key: 0 })

  const data = useDiscoverData()
  const outfits = useOutfits()
  const log = useLogRecommendation()
  const link = useLinkRecommendation()
  const save = useSaveOutfit()
  const wearOutfit = useMarkOutfitWorn()
  const wearItems = useMarkItemsWorn()
  const today = toDateKey(new Date())

  // Show a remembered suggestion's pieces as they are now; drop it if one was since deleted.
  const known = useMemo(() => new Map(data.candidates.map((c) => [c.item.id, c.item])), [data.candidates])
  const rec = useMemo(() => {
    if (!session.rec || data.isPending || !session.rec.pieces.every((p) => known.has(p.item.id))) return null
    return { ...session.rec, pieces: session.rec.pieces.map((p) => ({ ...p, item: known.get(p.item.id)! })) }
  }, [session.rec, data.isPending, known])
  const saved = rec ? (outfits.data ?? []).find((o) => comboKey(o.outfit_items.map((i) => i.clothing_item_id)) === rec.key) : undefined

  const input = (seed: number, exclude?: Set<string>, forChoice = choice, forOptions = options): EngineInput => ({
    candidates: data.candidates,
    prefs: toPreferences(forChoice, forOptions),
    history: data.history,
    today,
    seed,
    exclude,
  })

  function show(result: RecommendResult, skip: DiscoverSession['skip'] = {}, forChoice = choice) {
    if (!result.ok) {
      setSession((s) => ({ ...s, rec: null, failure: { message: result.message, missing: result.missing } }))
      return
    }
    const next = result.recommendation
    setSession((s) => ({ rec: next, failure: null, shown: [...s.shown.filter((k) => k !== next.key), next.key].slice(-60), skip, historyId: null }))
    log.mutate(
      { key: next.key, itemIds: next.pieces.map((p) => p.item.id), mode: forChoice.mode, score: next.score },
      { onSuccess: (id) => setSession((s) => (s.rec?.key === next.key ? { ...s, historyId: id } : s)) },
    )
  }

  const generate = (forChoice = choice, forOptions = options) => show(recommend(input(newSeed(), new Set(session.shown), forChoice, forOptions)), {}, forChoice)

  // Changing what to suggest shows the result straight away.
  const setChoice = (patch: Partial<DiscoverChoice>) => {
    const next = { ...choice, ...patch }
    setParams(choiceToParams(next), { replace: true })
    generate(next)
  }
  const changeOptions = (next: DiscoverOptions) => {
    setOptions(next)
    generate(choice, next)
  }

  // Open on an idea rather than an empty page (once, when the clothes have loaded).
  const started = useRef(false)
  useEffect(() => {
    if (started.current || !data.ready || data.items.length === 0) return
    started.current = true
    if (!rec) generate()
  })

  function swap(target: ReplaceTarget) {
    if (!rec) return
    const current = rec.pieces.filter((p) => (target === 'accessories' ? p.role === 'accessory' : p.role === target)).map((p) => p.item.id)
    const skipped = [...(session.skip[target] ?? []), ...current]
    let result = replacePiece(rec, target, input(newSeed()), new Set(skipped))
    let nextSkip = skipped
    if (!result.ok && (session.skip[target]?.length ?? 0) > 0) {
      // Every option has been shown once: start the cycle again.
      result = replacePiece(rec, target, input(newSeed()), new Set(current))
      nextSkip = current
    }
    if (!result.ok) {
      toast(result.message)
      return
    }
    show(result, { ...session.skip, [target]: nextSkip })
  }

  function onSave({ name, favourite }: { name: string; favourite: boolean }) {
    if (!rec) return
    save.mutate(
      {
        id: null,
        values: { ...EMPTY_OUTFIT_FORM, name, is_favourite: favourite, occasion: choice.mode === 'occasion' ? choice.occasion : '', style: choice.mode === 'style' ? choice.style : '' },
        selection: rec.pieces.map((p) => ({ itemId: p.item.id, role: p.role })),
      },
      {
        onSuccess: (outfit) => {
          setSaveSheet((s) => ({ ...s, open: false }))
          if (session.historyId) link.mutate({ historyId: session.historyId, outfitId: outfit.id })
          toast.success('Saved to My Outfits', { action: { label: 'View', onClick: () => navigate(`/outfits/${outfit.id}`) } })
        },
        onError: (e) => toast.error(e.message),
      },
    )
  }

  function onWear() {
    if (!rec) return
    if (saved) wearOutfit.mutate({ id: saved.id, wornOn: today })
    else wearItems.mutate({ itemIds: rec.pieces.map((p) => p.item.id), wornOn: today })
  }

  if (data.isPending) return <PageSkeleton />

  const hasCore = data.items.length > 0
  const canAddOuterwear = !!rec && !rec.pieces.some((p) => p.role === 'outerwear') && data.candidates.some((c) => c.role === 'outerwear')
  const wornToday = !!rec && rec.pieces.every((p) => p.item.last_worn_on === today)
  const palette = rec ? [...new Set(rec.pieces.map((p) => p.item.primary_colour).filter((c): c is string => !!c))] : []

  return (
    <>
      <PageHeader
        title="Discover"
        actions={
          hasCore && (
            <>
              <IconLink to="/trip" label="Pack for a trip">
                <Luggage className="size-[22px]" strokeWidth={1.75} />
              </IconLink>
              <IconButton label="Recent suggestions" onClick={() => setHistoryOpen(true)}>
                <History className="size-[22px]" strokeWidth={1.75} />
              </IconButton>
              <IconButton label="Suggestion options" onClick={() => setOptionsOpen(true)}>
                <SlidersHorizontal className="size-[22px]" strokeWidth={1.75} />
              </IconButton>
            </>
          )
        }
      />
      <OptionsSheet open={optionsOpen} onClose={() => setOptionsOpen(false)} options={options} onChange={changeOptions} />
      <HistorySheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        candidates={data.candidates}
        onPick={(row, pieces) => {
          const picked = evaluate(pieces, input(newSeed()))
          setHistoryOpen(false)
          if (!picked) return void toast("These pieces don't go together any more.")
          setSession((s) => ({ ...EMPTY_SESSION, rec: picked, shown: [...s.shown, picked.key].slice(-60), historyId: row.id }))
          window.scrollTo({ top: 0 })
        }}
      />
      <div className="px-5 pb-10 lg:px-10">
        {!hasCore ? (
          <EmptyState
            icon={<Compass />}
            title="Discover needs a few pieces first"
            description="Add at least one top, one bottom and one pair of shoes. NoDrobe will then suggest combinations by occasion, colour, style and weather."
            action={<ButtonLink to="/wardrobe/new" icon={<Plus className="size-4" />}>Add clothing</ButtonLink>}
          />
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-10">
            <section aria-label="What to suggest" className="space-y-3">
              <ChipRow label="Suggest by">
                {MODES.map((m) => (
                  <Chip key={m.value} selected={choice.mode === m.value} onClick={() => setChoice({ mode: m.value })}>
                    {m.label}
                  </Chip>
                ))}
              </ChipRow>

              <ModePanel choice={choice} setChoice={setChoice} />
            </section>

            <section aria-live="polite" className="mt-5 lg:mt-0">
              {session.failure && (
                <div role="alert" className="mb-6 rounded-[20px] bg-field p-5">
                  <p className="text-[15px]">{session.failure.message}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {session.failure.missing.length > 0 && !options.allowPartial && (
                      <Button size="sm" variant="secondary" onClick={() => changeOptions({ ...options, allowPartial: true })}>
                        Allow partial outfits
                      </Button>
                    )}
                    <ButtonLink size="sm" variant="secondary" to="/wardrobe/new" icon={<Plus className="size-4" />}>Add clothing</ButtonLink>
                  </div>
                </div>
              )}

              {rec && (
                <>
                  <SuggestionCard
                    rec={rec}
                    onExplain={() => setExplainOpen(true)}
                    onSwap={swap}
                    canAddOuterwear={canAddOuterwear}
                    actions={
                      <div className="grid grid-cols-3 gap-2 [&>*]:gap-1.5 [&>*]:px-1">
                        <Button onClick={() => generate()} icon={<RefreshCw className="size-4" aria-hidden />}>
                          Another
                        </Button>
                        {saved ? (
                          <ButtonLink to={`/outfits/${saved.id}`} variant="secondary" icon={<Check className="size-4" aria-hidden />}>
                            Saved
                          </ButtonLink>
                        ) : (
                          <Button variant="secondary" onClick={() => setSaveSheet((s) => ({ open: true, key: s.key + 1 }))}>
                            Save
                          </Button>
                        )}
                        <Button variant="secondary" disabled={wornToday} loading={wearOutfit.isPending || wearItems.isPending} onClick={onWear}>
                          {wornToday ? 'Worn today' : 'Wear today'}
                        </Button>
                      </div>
                    }
                  />

                  <ExplanationSheet open={explainOpen} onClose={() => setExplainOpen(false)} rec={rec} />
                  <SaveSuggestionSheet
                    key={saveSheet.key}
                    open={saveSheet.open}
                    onClose={() => setSaveSheet((s) => ({ ...s, open: false }))}
                    defaultName={uniqueOutfitName(suggestOutfitName(palette, choice.mode === 'occasion' ? choice.occasion : ''), (outfits.data ?? []).map((o) => o.name))}
                    defaultFavourite={false}
                    saving={save.isPending}
                    onSave={onSave}
                  />
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  )
}

function ModePanel({ choice, setChoice }: { choice: DiscoverChoice; setChoice: (p: Partial<DiscoverChoice>) => void }) {
  switch (choice.mode) {
    case 'random':
      return null
    case 'occasion':
      return (
        <ChipRow label="Occasion">
          {OCCASIONS.map((o) => (
            <Chip key={o.value} selected={choice.occasion === o.value} onClick={() => setChoice({ occasion: o.value })}>
              {o.label}
            </Chip>
          ))}
        </ChipRow>
      )
    case 'style':
      return (
        <ChipRow label="Style">
          {STYLES.map((o) => (
            <Chip key={o.value} selected={choice.style === o.value} onClick={() => setChoice({ style: o.value })}>
              {o.label}
            </Chip>
          ))}
        </ChipRow>
      )
    case 'weather':
      return (
        <div>
          <ChipRow label="Weather">
            {WEATHER_OPTIONS.map((o) => (
              <Chip key={o.value} selected={choice.weather === o.value} onClick={() => setChoice({ weather: o.value })}>
                {o.label}
              </Chip>
            ))}
          </ChipRow>
          <p className="mt-2 text-[13px] text-muted">Uses each piece's seasons and material where you've added them.</p>
        </div>
      )
    case 'colour':
      return (
        <div className="space-y-5">
          <div>
            <ChipRow label="Colour combination">
              <Chip selected={!choice.harmony} onClick={() => setChoice({ harmony: '' })}>
                Any
              </Chip>
              {HARMONIES.map((h) => (
                <Chip key={h.value} selected={choice.harmony === h.value} onClick={() => setChoice({ harmony: h.value })}>
                  {h.label}
                </Chip>
              ))}
            </ChipRow>
            <p className="mt-2 text-[13px] text-muted">{HARMONIES.find((h) => h.value === choice.harmony)?.description ?? 'Any colours that go well together'}</p>
          </div>
          <ColourPicker label="Build around" hint="Optional" value={choice.colour} onChange={(colour) => setChoice({ colour })} allowNone />
        </div>
      )
  }
}
