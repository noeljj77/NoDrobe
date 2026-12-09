import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Check, Compass, Heart, History, Plus, RefreshCw, Shirt, Sparkles } from 'lucide-react'
import { Button, ButtonLink, Chip, ChipRow, EmptyState, IconButton, PageHeader } from '@/components/common'
import { HistorySheet } from '@/components/discover/HistorySheet'
import { ColourPicker } from '@/components/wardrobe/ColourPicker'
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
import { useMarkOutfitWorn, useOutfitQuickUpdate, useOutfits, useSaveOutfit } from '@/features/outfits/hooks'
import { EMPTY_OUTFIT_FORM } from '@/features/outfits/schema'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useStoredState } from '@/hooks/useStoredState'
import { comboKey, newSeed, recommend, replacePiece, evaluate, type EngineInput, type RecommendResult, type ReplaceTarget } from '@/services/recommendation'
import { HARMONIES } from '@/services/recommendation/colour'
import { WEATHER_OPTIONS } from '@/services/recommendation/weather'


const SWAPS: { target: ReplaceTarget; label: string }[] = [
  { target: 'top', label: 'Top' },
  { target: 'full_body', label: 'Full outfit' },
  { target: 'bottom', label: 'Bottom' },
  { target: 'footwear', label: 'Shoes' },
  { target: 'outerwear', label: 'Outerwear' },
  { target: 'accessories', label: 'Accessories' },
]

export function DiscoverPage() {
  useDocumentTitle('Discover')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const choice = useMemo(() => choiceFromParams(params), [params])
  const setChoice = (patch: Partial<DiscoverChoice>) => setParams(choiceToParams({ ...choice, ...patch }), { replace: true })
  const [options, setOptions] = useStoredState<DiscoverOptions>('local', 'nodrobe.discover.options', DEFAULT_OPTIONS)
  const [session, setSession] = useStoredState<DiscoverSession>('session', SESSION_KEY, EMPTY_SESSION)
  const [explainOpen, setExplainOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [saveSheet, setSaveSheet] = useState<{ open: boolean; favourite: boolean; key: number }>({ open: false, favourite: false, key: 0 })

  const data = useDiscoverData()
  const outfits = useOutfits()
  const log = useLogRecommendation()
  const link = useLinkRecommendation()
  const save = useSaveOutfit()
  const quick = useOutfitQuickUpdate()
  const wearOutfit = useMarkOutfitWorn()
  const wearItems = useMarkItemsWorn()
  const today = toDateKey(new Date())

  // Drop a remembered suggestion whose pieces were since deleted.
  const known = useMemo(() => new Set(data.candidates.map((c) => c.item.id)), [data.candidates])
  const rec = session.rec && !data.isPending && session.rec.pieces.every((p) => known.has(p.item.id)) ? session.rec : null
  const saved = rec ? (outfits.data ?? []).find((o) => comboKey(o.outfit_items.map((i) => i.clothing_item_id)) === rec.key) : undefined

  const input = (seed: number, exclude?: Set<string>): EngineInput => ({
    candidates: data.candidates,
    prefs: toPreferences(choice, options),
    history: data.history,
    today,
    seed,
    exclude,
  })

  function show(result: RecommendResult, skip: DiscoverSession['skip'] = {}) {
    if (!result.ok) {
      setSession((s) => ({ ...s, rec: null, failure: { message: result.message, missing: result.missing } }))
      return
    }
    const next = result.recommendation
    setSession((s) => ({ rec: next, failure: null, shown: [...s.shown.filter((k) => k !== next.key), next.key].slice(-60), skip, historyId: null, wornToday: false }))
    log.mutate(
      { key: next.key, itemIds: next.pieces.map((p) => p.item.id), mode: choice.mode, score: next.score },
      { onSuccess: (id) => setSession((s) => (s.rec?.key === next.key ? { ...s, historyId: id } : s)) },
    )
  }

  const generate = () => show(recommend(input(newSeed(), new Set(session.shown))))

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

  function onFavourite() {
    if (saved) quick.mutate({ id: saved.id, patch: { is_favourite: !saved.is_favourite } })
    else setSaveSheet((s) => ({ open: true, favourite: true, key: s.key + 1 }))
  }

  function onWear() {
    if (!rec) return
    const done = { onSuccess: () => setSession((s) => ({ ...s, wornToday: true })) }
    if (saved) wearOutfit.mutate({ id: saved.id, wornOn: today }, done)
    else wearItems.mutate({ itemIds: rec.pieces.map((p) => p.item.id), wornOn: today }, done)
  }

  if (data.isPending) return <PageSkeleton />

  const hasCore = data.items.length > 0
  const present = new Set(rec?.pieces.map((p) => (p.role === 'accessory' ? 'accessories' : p.role)))
  const owns = (role: string) => data.candidates.some((c) => c.role === role)
  const swaps = SWAPS.filter((s) =>
    s.target === 'outerwear' ? owns('outerwear') : s.target === 'accessories' ? options.accessories && owns('accessory') : present.has(s.target),
  )
  const palette = rec ? [...new Set(rec.pieces.map((p) => p.item.primary_colour).filter((c): c is string => !!c))] : []

  return (
    <>
      <PageHeader
        title="Discover"
        subtitle="Outfit ideas made only from clothes you own."
        actions={
          hasCore && (
            <IconButton label="Recent suggestions" onClick={() => setHistoryOpen(true)}>
              <History className="size-[22px]" strokeWidth={1.5} />
            </IconButton>
          )
        }
      />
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
            <section aria-label="What to suggest" className="space-y-5">
              <ChipRow label="Suggest by">
                {MODES.map((m) => (
                  <Chip key={m.value} selected={choice.mode === m.value} onClick={() => setChoice({ mode: m.value })}>
                    {m.label}
                  </Chip>
                ))}
              </ChipRow>

              <ModePanel choice={choice} setChoice={setChoice} />

              <div className="flex flex-wrap gap-2" role="group" aria-label="Options">
                <Toggle label="Accessories" on={options.accessories} onChange={(v) => setOptions({ ...options, accessories: v })} />
                <Toggle label="Allow partial outfits" on={options.allowPartial} onChange={(v) => setOptions({ ...options, allowPartial: v })} />
                <Toggle label="Ignore wear history" on={options.ignoreHistory} onChange={(v) => setOptions({ ...options, ignoreHistory: v })} />
              </div>

              <Button fullWidth size="lg" onClick={generate} icon={rec ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}>
                {rec ? 'Regenerate' : 'Generate outfit'}
              </Button>
            </section>

            <section aria-live="polite" className="mt-8 lg:mt-0">
              {session.failure && (
                <div role="alert" className="mb-6 rounded-2xl border border-line bg-surface p-5">
                  <p className="text-[15px]">{session.failure.message}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {session.failure.missing.length > 0 && !options.allowPartial && (
                      <Button size="sm" variant="secondary" onClick={() => setOptions({ ...options, allowPartial: true })}>
                        Allow partial outfits
                      </Button>
                    )}
                    <ButtonLink size="sm" variant="secondary" to="/wardrobe/new" icon={<Plus className="size-4" />}>Add clothing</ButtonLink>
                  </div>
                </div>
              )}

              {rec ? (
                <>
                  <SuggestionCard rec={rec} onExplain={() => setExplainOpen(true)} />

                  {swaps.length > 0 && (
                    <div className="mt-5">
                      <h3 className="mb-2 text-sm font-medium">Swap</h3>
                      <ChipRow label="Swap a piece">
                        {swaps.map((s) => (
                          <Chip key={s.target} onClick={() => swap(s.target)}>
                            {s.target === 'outerwear' && !present.has('outerwear') ? <Plus className="size-3.5" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
                            {s.target === 'outerwear' && !present.has('outerwear') ? 'Add outerwear' : s.label}
                          </Chip>
                        ))}
                      </ChipRow>
                    </div>
                  )}

                  <div className="mt-6 grid grid-cols-[1fr_auto] gap-2">
                    {saved ? (
                      <ButtonLink to={`/outfits/${saved.id}`} variant="secondary" icon={<Check className="size-4" />}>
                        Saved as {saved.name}
                      </ButtonLink>
                    ) : (
                      <Button onClick={() => setSaveSheet((s) => ({ open: true, favourite: false, key: s.key + 1 }))}>Save to My Outfits</Button>
                    )}
                    <Button
                      variant="secondary"
                      onClick={onFavourite}
                      aria-pressed={saved ? saved.is_favourite : false}
                      aria-label={saved?.is_favourite ? 'Remove from favourites' : 'Favourite'}
                      icon={<Heart className={saved?.is_favourite ? 'size-4 fill-current' : 'size-4'} />}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    fullWidth
                    className="mt-2"
                    disabled={session.wornToday}
                    loading={wearOutfit.isPending || wearItems.isPending}
                    onClick={onWear}
                    icon={session.wornToday ? <Check className="size-4" /> : <Shirt className="size-4" />}
                  >
                    {session.wornToday ? 'Worn today' : 'Wear this today'}
                  </Button>

                  <ExplanationSheet open={explainOpen} onClose={() => setExplainOpen(false)} rec={rec} />
                  <SaveSuggestionSheet
                    key={saveSheet.key}
                    open={saveSheet.open}
                    onClose={() => setSaveSheet((s) => ({ ...s, open: false }))}
                    defaultName={uniqueOutfitName(suggestOutfitName(palette, choice.mode === 'occasion' ? choice.occasion : ''), (outfits.data ?? []).map((o) => o.name))}
                    defaultFavourite={saveSheet.favourite}
                    saving={save.isPending}
                    onSave={onSave}
                  />
                </>
              ) : (
                !session.failure && (
                  <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
                    <Sparkles className="mx-auto size-6 text-muted" strokeWidth={1.5} aria-hidden />
                    <p className="mt-3 text-[15px]">Pick how to choose, then generate an outfit.</p>
                    <p className="mt-1 text-[13px] text-muted">Only clean clothes are used, and recent suggestions aren't repeated.</p>
                  </div>
                )
              )}
            </section>
          </div>
        )}
      </div>
    </>
  )
}

function ModePanel({ choice, setChoice }: { choice: DiscoverChoice; setChoice: (p: Partial<DiscoverChoice>) => void }) {
  const hint = MODES.find((m) => m.value === choice.mode)?.hint
  switch (choice.mode) {
    case 'random':
      return <p className="text-[13px] text-muted">{hint}. Works with everything in your wardrobe.</p>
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

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Chip selected={on} onClick={() => onChange(!on)} className="h-8 px-3 text-[13px]">
      {on && <Check className="size-3.5" aria-hidden />}
      {label}
    </Chip>
  )
}
