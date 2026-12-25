import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronDown, Plus, Shuffle } from 'lucide-react'
import { toast } from 'sonner'
import { Button, ButtonLink, Chip, ChipRow, EmptyState, FormRow, IconButton, ListGroup, MenuSelect, Switch, TextArea } from '@/components/common'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { DraftRestoredNotice } from '@/components/layout/DraftNotices'
import { PageSkeleton } from '@/components/layout/PageSkeleton'
import { ItemPickerSheet } from '@/components/outfits/ItemPickerSheet'
import { RatingInput } from '@/components/outfits/Rating'
import { SwipeRow } from '@/components/outfits/SwipeRow'
import { TagInput } from '@/components/outfits/TagInput'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { OCCASIONS, STYLES } from '@/features/clothing/options'
import { useCategories } from '@/features/clothing/hooks'
import type { CategoryIndex, ClothingItem } from '@/features/clothing/types'
import { MAX_OUTFIT_ITEMS, paletteOf, selectionFromOutfit, suggestOutfitName } from '@/features/outfits/builder'
import { useItemMap, useOutfit, useSaveOutfit } from '@/features/outfits/hooks'
import { ROLE_BY_ID, roleForItem } from '@/features/outfits/roles'
import { EMPTY_OUTFIT_FORM, outfitFormSchema, outfitToFormValues, type OutfitFormValues } from '@/features/outfits/schema'
import { addRow, loadLayout, optionsFor, rowsFromDraft, rowsFromSelection, saveLayout, selectionOf, shuffleRows, startRows, suggestPieces, type StudioRow } from '@/features/outfits/studio'
import type { OutfitRole } from '@/features/outfits/types'
import { newSeed } from '@/services/recommendation/random'
import { findAttempt, type OutfitAttempt } from '@/features/outfits/api'
import { useRestorableDraft } from '@/hooks/useFormDraft'
import type { Draft } from '@/services/offline/drafts'
import { markScreen } from '@/utils/currentScreen'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'
import { reportProblem } from '@/services/problems/report'

const FORM_ID = 'outfit-form'

/** An unfinished outfit, kept on the phone. */
interface OutfitDraft {
  form: OutfitFormValues
  rows: StudioRow[]
  /** The name was typed, not suggested. */
  named: boolean
  /** How it was being saved, if it was. */
  attempt?: OutfitAttempt
}

/** An outfit that was being saved when the app was closed or reloaded: did it get there? */
const findSaved = async (d: Draft<OutfitDraft>) => (d.values.attempt ? (await findAttempt(d.values.attempt))?.name : null)

/** /outfits/new (optionally ?item=<id> to start from a piece) and /outfits/:id/edit */
export function OutfitBuilderPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const editing = !!id
  useDocumentTitle(editing ? 'Edit outfit' : 'New outfit')
  const outfit = useOutfit(id ?? '')
  const { map, data: items, isPending: itemsPending } = useItemMap()
  const { index: categories, isPending: categoriesPending } = useCategories()

  const startId = params.get('item')
  const draft = useRestorableDraft<OutfitDraft>(id ? `outfit:${id}` : startId ? `outfit:new:${startId}` : 'outfit:new', undefined, undefined, id ? undefined : findSaved)

  if (!draft.ready || itemsPending || categoriesPending || (editing && outfit.isPending)) return <PageSkeleton />
  if (editing && !outfit.data) {
    return (
      <FocusScreen title="Edit outfit" onClose={() => navigate('/outfits')}>
        <EmptyState title="This outfit no longer exists" description="It may have been deleted." action={<ButtonLink to="/outfits">Back to outfits</ButtonLink>} />
      </FocusScreen>
    )
  }

  const layout = loadLayout()
  const startItem = startId ? map.get(startId) : undefined
  const kept = draft.values

  return (
    <Builder
      key={draft.restored ? 'draft' : 'saved'}
      draft={draft}
      outfitId={id ?? null}
      initialRows={() =>
        kept
          ? rowsFromDraft(kept.rows, (itemId) => map.has(itemId))
          : editing
          ? rowsFromSelection(selectionFromOutfit(outfit.data!.outfit_items).filter((s) => map.has(s.itemId)))
          : startRows(layout, items ?? [], categories, startItem, suggestPieces(layout, items ?? [], categories, toDateKey(new Date()), newSeed(), startItem))
      }
      initialValues={editing ? outfitToFormValues(outfit.data!) : EMPTY_OUTFIT_FORM}
      items={items ?? []}
      itemMap={map}
      categories={categories}
    />
  )
}

interface BuilderProps {
  draft: ReturnType<typeof useRestorableDraft<OutfitDraft>>
  outfitId: string | null
  initialRows: () => StudioRow[]
  initialValues: OutfitFormValues
  items: ClothingItem[]
  itemMap: ReadonlyMap<string, ClothingItem>
  categories: CategoryIndex
}

/** What the browse sheet is open for: a row's slot, or a piece to add. */
type Browsing = { rowKey: string | null; role: OutfitRole | 'any'; title: string }

const EMPTY_TEXT: Partial<Record<OutfitRole, string>> = { top: 'No tops yet', bottom: 'No bottoms yet', footwear: 'No footwear yet' }

function Builder({ draft, outfitId, initialRows, initialValues, items, itemMap, categories }: BuilderProps) {
  const navigate = useNavigate()
  const goBack = useGoBack(outfitId ? `/outfits/${outfitId}` : '/outfits')
  const save = useSaveOutfit({ form: true, earlier: draft.values?.attempt })
  const [rows, setRows] = useState(initialRows)
  const [touched, setTouched] = useState(draft.restored)
  const [browsing, setBrowsing] = useState<Browsing | null>(null)

  const form = useForm<OutfitFormValues>({ resolver: zodResolver(outfitFormSchema), defaultValues: draft.values?.form ?? initialValues })
  const { register, control, handleSubmit, setValue, getValues, subscribe, formState } = form
  const named = useRef(!!outfitId || !!draft.values?.named)
  const occasion = useWatch({ control, name: 'occasion' })

  const selection = useMemo(() => selectionOf(rows), [rows])
  const palette = useMemo(() => paletteOf(selection, itemMap), [selection, itemMap])
  const selectedIds = useMemo(() => new Set(selection.map((s) => s.itemId)), [selection])
  const options = useRowOptions(rows, items, categories)

  // Suggest a name ("Navy & white casual") for new outfits until the user types one.
  useEffect(() => {
    if (named.current) return
    setValue('name', suggestOutfitName(palette, occasion))
  }, [palette, occasion, setValue])

  // Kept on the phone from the first change until saved or cancelled.
  const { save: saveDraft } = draft
  const attempt = useRef(draft.values?.attempt)
  const keep = useCallback(
    () => saveDraft({ values: { form: getValues(), rows, named: named.current, attempt: attempt.current } }),
    [saveDraft, getValues, rows],
  )
  useEffect(() => {
    if (touched) keep()
  }, [touched, keep])
  useEffect(() => {
    return subscribe({
      formState: { values: true },
      callback: ({ name, type }) => {
        if (type !== 'change') return // set by the app, not typed
        if (name === 'name') named.current = true
        setTouched(true)
        keep()
      },
    })
  }, [subscribe, keep])

  const change = useCallback((next: (rows: StudioRow[]) => StudioRow[]) => {
    setRows(next)
    setTouched(true)
  }, [])
  const onSwipe = useCallback((key: string, itemId: string) => change((all) => all.map((r) => (r.key === key ? { ...r, itemId } : r))), [change])
  const onToggleLock = useCallback((key: string) => setRows((all) => all.map((r) => (r.key === key ? { ...r, locked: !r.locked } : r))), [])
  const onRemove = useCallback((key: string) => change((all) => all.filter((r) => r.key !== key)), [change])
  const onBrowse = useCallback(
    (key: string) => {
      // The key starts with the row's role, e.g. "top-3".
      const role = key.slice(0, key.lastIndexOf('-')) as OutfitRole
      setBrowsing({ rowKey: key, role, title: ROLE_BY_ID.get(role)!.prompt })
    },
    [],
  )

  // After choosing in the sheet, the focus goes to the chosen piece. (The sheet gives it back to the one it
  // was opened from, by now off to the side, where Return would swap the old piece back in.)
  const picked = useRef<string | null>(null)
  useEffect(() => {
    if (!picked.current) return
    document.querySelector<HTMLElement>(`[data-worn="${picked.current}"]`)?.focus({ preventScroll: true })
    picked.current = null
  }, [rows, browsing])

  const onPick = (item: ClothingItem) => {
    if (!browsing) return
    picked.current = item.id
    const { rowKey, role } = browsing
    setBrowsing(null)
    if (rowKey) {
      change((all) => all.filter((r) => r.key === rowKey || r.itemId !== item.id).map((r) => (r.key === rowKey ? { ...r, itemId: item.id } : r)))
      return
    }
    const natural = role === 'any' ? roleForItem(item, categories) : role
    // A second top, say, is worn as an extra rather than replacing the first.
    const taken = role === 'any' && ROLE_BY_ID.get(natural)?.single && rows.some((r) => r.role === natural && r.itemId && r.itemId !== item.id)
    change((all) => addRow(all, taken ? 'other' : natural, item.id))
  }

  /** Add a row showing the first piece that fits; with nothing to show, open the sheet instead. */
  const add = (role: OutfitRole) => {
    const next = addRow(rows, role, null)
    const added = next.find((r) => r.role === role && r.itemId === null)!
    const first = optionsFor(added, next, items, categories)[0]
    if (!first) {
      setBrowsing({ rowKey: null, role, title: ROLE_BY_ID.get(role)!.prompt })
      return
    }
    change(() => next.map((r) => (r === added ? { ...r, itemId: first.id } : r)))
  }

  const has = (role: OutfitRole) => rows.some((r) => r.role === role)
  const addable = (['outerwear', 'top', 'full_body', 'bottom', 'footwear', 'accessory'] as const).filter((role) => {
    if (role === 'accessory') return true
    if (role === 'full_body') return !has(role) && items.some((i) => roleForItem(i, categories) === role)
    return !has(role)
  })
  const canShuffle = rows.some((r) => !r.locked && (options.get(r.key)?.length ?? 0) > 1)

  const close = () => {
    if (touched && !window.confirm('Discard this outfit? Your changes will be lost.')) return
    void draft.clear()
    goBack()
  }

  const onSubmit = async (values: OutfitFormValues) => {
    if (selection.length === 0) {
      toast.error('Add at least one piece of clothing')
      return
    }
    const stillHere = markScreen()
    try {
      const saved = await save.mutateAsync({
        id: outfitId,
        values,
        selection,
        onSend: (sent) => {
          attempt.current = sent
          return draft.sending({ values: { form: values, rows, named: named.current, attempt: sent } })
        },
      })
      void draft.clear() // saved: never wait for the phone's own storage
      if (!outfitId) saveLayout(rows)
      toast.success(outfitId ? 'Outfit saved' : `${saved.name} created`)
      if (!stillHere()) return
      if (outfitId) goBack()
      else navigate(`/outfits/${saved.id}`, { replace: true })
    } catch (e) {
      draft.resume()
      reportProblem('outfit: not saved', e)
      toast.error(e instanceof Error ? e.message : "Couldn't save this outfit")
    }
  }

  return (
    <FocusScreen
      title={outfitId ? 'Edit outfit' : 'New outfit'}
      onClose={close}
      closeLabel="Cancel"
      action={
        <IconButton label="Shuffle" onClick={() => change((all) => shuffleRows(all, items, categories))} disabled={!canShuffle}>
          <Shuffle className="size-[22px]" strokeWidth={2} />
        </IconButton>
      }
      footer={
        <Button type="submit" form={FORM_ID} size="lg" fullWidth loading={save.isPending} disabled={selection.length === 0}>
          {selection.length === 0 ? 'Add a piece to start' : outfitId ? 'Save changes' : 'Save outfit'}
        </Button>
      }
    >
      {draft.restored && <DraftRestoredNotice onStartOver={draft.startOver} />}
      {/* The outfit, top to toe. Same colour as the photos' backing, so the pieces lie on one surface. */}
      <section aria-label="Outfit" className="-mx-5 -mt-4 bg-well pt-3 sm:mx-0 sm:mt-0 sm:rounded-[20px] dark:bg-transparent">
        {rows.map((r) => {
          const info = ROLE_BY_ID.get(r.role)!
          return (
            <SwipeRow
              key={r.key}
              id={r.key}
              label={info.short}
              emptyText={EMPTY_TEXT[r.role] ?? 'Nothing here yet'}
              options={options.get(r.key) ?? []}
              value={r.itemId}
              locked={r.locked}
              small={r.role === 'footwear' || r.role === 'accessory'}
              onChange={onSwipe}
              onBrowse={onBrowse}
              onToggleLock={onToggleLock}
              onRemove={onRemove}
            />
          )
        })}
        {rows.length === 0 && <p className="px-5 py-12 text-center text-[15px] text-muted">Nothing on yet. Add a piece below.</p>}
      </section>

      <div className="mt-4">
        <ChipRow label="Add to the outfit">
          {rows.length < MAX_OUTFIT_ITEMS && (
            <>
              {addable.map((role) => (
                <Chip key={role} onClick={() => add(role)}>
                  <Plus className="size-4 text-tint" strokeWidth={2.25} aria-hidden />
                  {ROLE_BY_ID.get(role)!.short}
                </Chip>
              ))}
              <Chip onClick={() => setBrowsing({ rowKey: null, role: 'any', title: 'Add any piece' })}>
                <Plus className="size-4 text-tint" strokeWidth={2.25} aria-hidden />
                Any piece
              </Chip>
            </>
          )}
        </ChipRow>
      </div>

      <form id={FORM_ID} onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="mt-7">
        <ListGroup title="Details">
          <FormRow label="Name" error={formState.errors.name?.message}>
            <input
              placeholder="e.g. Monday office"
              autoCapitalize="sentences"
              enterKeyHint="done"
              aria-invalid={formState.errors.name ? true : undefined}
              className="min-w-0 flex-1 bg-transparent text-right text-text outline-none placeholder:text-muted"
              {...register('name')}
            />
          </FormRow>
          <FormRow label="Occasion">
            <MenuSelect options={OCCASIONS} {...register('occasion')} />
          </FormRow>
          <FormRow label="Style">
            <MenuSelect options={STYLES} {...register('style')} />
          </FormRow>
          <Controller control={control} name="rating" render={({ field }) => <RatingInput inline value={field.value} onChange={field.onChange} label="Rating" />} />
          <Controller
            control={control}
            name="is_favourite"
            render={({ field }) => (
              <FormRow label="Favourite">
                <Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />
              </FormRow>
            )}
          />
        </ListGroup>

        <details open={!!(formState.defaultValues?.tags?.length || formState.defaultValues?.description)} className="group rounded-[20px] bg-field">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-[17px] [&::-webkit-details-marker]:hidden">
            Tags and notes
            <ChevronDown className="size-5 text-muted transition-transform group-open:rotate-180" strokeWidth={2} aria-hidden />
          </summary>
          <div className="flex flex-col gap-6 px-4 pt-2 pb-5 [--c-field:var(--c-fill)]">
            <Controller control={control} name="tags" render={({ field }) => <TagInput label="Tags" value={field.value} onChange={field.onChange} inputRef={field.ref} error={formState.errors.tags?.message} />} />
            <TextArea label="Notes" error={formState.errors.description?.message} {...register('description')} />
          </div>
        </details>
      </form>

      <ItemPickerSheet
        open={browsing !== null}
        onClose={() => setBrowsing(null)}
        title={browsing?.title ?? ''}
        section={browsing && browsing.role !== 'any' ? ROLE_BY_ID.get(browsing.role)!.section : 'all'}
        items={items}
        categories={categories}
        selectedIds={selectedIds}
        onPick={onPick}
      />
    </FocusScreen>
  )
}

type RowOptions = ReadonlyMap<string, ClothingItem[]>

/** Each row's clothes. A list is kept as it is while its contents are the same, so rows only move when they must. */
function useRowOptions(rows: StudioRow[], items: ClothingItem[], categories: CategoryIndex): RowOptions {
  const [kept, setKept] = useState<{ rows: StudioRow[]; items: ClothingItem[]; map: RowOptions } | null>(null)
  if (kept?.rows === rows && kept.items === items) return kept.map
  const map = new Map(
    rows.map((r) => {
      const now = optionsFor(r, rows, items, categories)
      const before = kept?.map.get(r.key)
      return [r.key, before?.length === now.length && before.every((x, i) => x === now[i]) ? before : now] as const
    }),
  )
  setKept({ rows, items, map })
  return map
}
