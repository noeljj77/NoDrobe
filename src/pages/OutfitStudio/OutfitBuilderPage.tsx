import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeftRight, Heart, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button, ButtonLink, Chip, EmptyState, TextArea, TextField } from '@/components/common'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { PageSkeleton } from '@/components/layout/PageSkeleton'
import { ItemPickerSheet } from '@/components/outfits/ItemPickerSheet'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { RatingInput } from '@/components/outfits/Rating'
import { TagInput } from '@/components/outfits/TagInput'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { labelFor, OCCASIONS, STYLES, type Option } from '@/features/clothing/options'
import { useCategories } from '@/features/clothing/hooks'
import type { CategoryIndex, ClothingItem } from '@/features/clothing/types'
import { nextSuggestedRole, paletteOf, placeItem, removeItem, selectionFromOutfit, suggestOutfitName } from '@/features/outfits/builder'
import { useItemMap, useOutfit, useSaveOutfit } from '@/features/outfits/hooks'
import { ROLE_BY_ID, roleForItem, type RoleInfo } from '@/features/outfits/roles'
import { EMPTY_OUTFIT_FORM, outfitFormSchema, outfitToFormValues, type OutfitFormValues } from '@/features/outfits/schema'
import type { OutfitRole, Selection } from '@/features/outfits/types'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getColour } from '@/services/colour/palette'
import { cn } from '@/utils/cn'

const FORM_ID = 'outfit-form'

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

  if (itemsPending || categoriesPending || (editing && outfit.isPending)) return <PageSkeleton />
  if (editing && !outfit.data) {
    return (
      <FocusScreen title="Edit outfit" onClose={() => navigate('/outfits')}>
        <EmptyState title="This outfit no longer exists" description="It may have been deleted." action={<ButtonLink to="/outfits">Back to outfits</ButtonLink>} />
      </FocusScreen>
    )
  }

  const startItem = params.get('item') ? map.get(params.get('item')!) : undefined
  const initialSelection: Selection[] = editing
    ? selectionFromOutfit(outfit.data!.outfit_items).filter((s) => map.has(s.itemId))
    : startItem
      ? [{ itemId: startItem.id, role: roleForItem(startItem, categories) }]
      : []

  return (
    <Builder
      outfitId={id ?? null}
      initialSelection={initialSelection}
      initialValues={editing ? outfitToFormValues(outfit.data!) : EMPTY_OUTFIT_FORM}
      items={items ?? []}
      itemMap={map}
      categories={categories}
    />
  )
}

interface BuilderProps {
  outfitId: string | null
  initialSelection: Selection[]
  initialValues: OutfitFormValues
  items: ClothingItem[]
  itemMap: ReadonlyMap<string, ClothingItem>
  categories: CategoryIndex
}

type PickerTarget = { role: OutfitRole | 'any'; replacing?: string; title: string; section: RoleInfo['section'] }

function Builder({ outfitId, initialSelection, initialValues, items, itemMap, categories }: BuilderProps) {
  const navigate = useNavigate()
  const save = useSaveOutfit()
  const [selection, setSelection] = useState(initialSelection)
  const [picker, setPicker] = useState<PickerTarget | null>(null)
  const [selectionTouched, setSelectionTouched] = useState(false)

  const form = useForm<OutfitFormValues>({ resolver: zodResolver(outfitFormSchema), defaultValues: initialValues })
  const { register, control, handleSubmit, setValue, getFieldState, formState } = form
  const occasion = useWatch({ control, name: 'occasion' })

  const pieces = useMemo(() => selection.map((s) => itemMap.get(s.itemId)).filter((i): i is ClothingItem => !!i), [selection, itemMap])
  const palette = useMemo(() => paletteOf(selection, itemMap), [selection, itemMap])
  const selectedIds = useMemo(() => new Set(selection.map((s) => s.itemId)), [selection])
  const suggested = nextSuggestedRole(selection)

  // Suggest a name ("Navy & white casual") for new outfits until the user types one.
  useEffect(() => {
    if (outfitId || getFieldState('name').isDirty) return
    setValue('name', suggestOutfitName(palette, occasion))
  }, [outfitId, palette, occasion, setValue, getFieldState])

  const update = (next: Selection[]) => {
    setSelection(next)
    setSelectionTouched(true)
  }

  const onPick = (item: ClothingItem) => {
    if (!picker) return
    let role: OutfitRole
    if (picker.role === 'any') {
      // Use the piece's natural slot if it's free, otherwise add it as an extra.
      const natural = roleForItem(item, categories)
      const taken = ROLE_BY_ID.get(natural)?.single && selection.some((s) => s.role === natural && s.itemId !== item.id)
      role = taken ? 'other' : natural
    } else role = picker.role
    update(placeItem(selection, role, item.id, picker.replacing))
    setPicker(null)
  }

  const openSlot = (info: RoleInfo, replacing?: string) =>
    setPicker({ role: info.role, replacing, title: replacing ? `Change ${info.label.toLowerCase()}` : info.prompt, section: info.section })

  const close = () => {
    if ((selectionTouched || formState.isDirty) && !window.confirm('Discard this outfit? Your changes will be lost.')) return
    navigate(-1)
  }

  const onSubmit = async (values: OutfitFormValues) => {
    if (selection.length === 0) {
      toast.error('Add at least one piece of clothing')
      return
    }
    try {
      const saved = await save.mutateAsync({ id: outfitId, values, selection })
      toast.success(outfitId ? 'Outfit saved' : `${saved.name} created`)
      navigate(`/outfits/${saved.id}`, { replace: true })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save this outfit")
    }
  }

  // Slots follow the natural building order: top, bottom, footwear, then optional outerwear.
  const coreRoles = (['top', 'bottom', 'footwear', 'outerwear'] as const).map((r) => ROLE_BY_ID.get(r)!)
  const fullBody = selection.filter((s) => s.role === 'full_body')
  const multi = (role: OutfitRole) => selection.filter((s) => s.role === role)

  return (
    <FocusScreen
      title={outfitId ? 'Edit outfit' : 'New outfit'}
      onClose={close}
      closeLabel="Cancel"
      footer={
        <Button type="submit" form={FORM_ID} size="lg" fullWidth loading={save.isPending} disabled={selection.length === 0}>
          {selection.length === 0 ? 'Add a piece to start' : outfitId ? 'Save changes' : 'Save outfit'}
        </Button>
      }
    >
      <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_1fr] lg:gap-10">
        <div className="lg:sticky lg:top-20 lg:self-start">
          {pieces.length === 0 ? (
            <div className="flex aspect-[5/2] w-full items-center justify-center rounded-[var(--radius-photo)] bg-well px-6 text-center text-[15px] text-muted">
              Your outfit appears here as you add pieces
            </div>
          ) : (
            <OutfitCollage pieces={pieces} max={6} label="Outfit preview" className="mx-auto aspect-square w-full max-w-sm" />
          )}
          {palette.length > 0 && (
            <div className="mt-3 flex items-center justify-center gap-1.5" aria-label={`Colours: ${palette.map((c) => getColour(c)?.label ?? c).join(', ')}`}>
              {palette.map((c) => (
                <span key={c} className="size-4 rounded-full border border-black/10" style={{ backgroundColor: getColour(c)?.hex }} title={getColour(c)?.label} />
              ))}
            </div>
          )}
        </div>

        <div>
          <section className="mt-6 lg:mt-0" aria-labelledby="pieces-heading">
            <h2 id="pieces-heading" className="mb-3 text-sm font-medium">
              Pieces <span className="font-normal text-muted">· {selection.length}</span>
            </h2>
            <ul className="flex flex-col gap-2">
              {coreRoles.map((info) => {
                const current = selection.find((s) => s.role === info.role)
                // A full-body piece (e.g. a saree or jumpsuit) stands in for top and bottom.
                if (!current && fullBody.length && (info.role === 'top' || info.role === 'bottom')) return null
                return current ? (
                  <PieceRow key={info.role} label={info.label} item={itemMap.get(current.itemId)!} onChange={() => openSlot(info, current.itemId)} onRemove={() => update(removeItem(selection, current.itemId))} />
                ) : (
                  <EmptySlot key={info.role} label={info.prompt} optional={info.role === 'outerwear'} highlighted={suggested === info.role} onClick={() => openSlot(info)} />
                )
              })}
              {fullBody.map((s) => (
                <PieceRow key={s.itemId} label="Full outfit" item={itemMap.get(s.itemId)!} onChange={() => openSlot(ROLE_BY_ID.get('full_body')!, s.itemId)} onRemove={() => update(removeItem(selection, s.itemId))} />
              ))}
              {(['accessory', 'other'] as const).flatMap((role) =>
                multi(role).map((s) => (
                  <PieceRow
                    key={s.itemId}
                    label={role === 'accessory' ? 'Accessory' : 'Extra'}
                    item={itemMap.get(s.itemId)!}
                    onChange={() => openSlot(ROLE_BY_ID.get(role)!, s.itemId)}
                    onRemove={() => update(removeItem(selection, s.itemId))}
                  />
                )),
              )}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Chip onClick={() => openSlot(ROLE_BY_ID.get('accessory')!)} className="border-dashed">
                <Plus className="size-3.5" aria-hidden />
                Accessory
              </Chip>
              <Chip onClick={() => setPicker({ role: 'any', title: 'Add another piece', section: 'all' })} className="border-dashed">
                <Plus className="size-3.5" aria-hidden />
                Any other piece
              </Chip>
            </div>
          </section>

          <form id={FORM_ID} onSubmit={handleSubmit(onSubmit)} noValidate className="mt-9 flex flex-col gap-7">
            <TextField label="Name" placeholder="e.g. Monday office" error={formState.errors.name?.message} {...register('name')} />

            <Controller control={control} name="occasion" render={({ field }) => <SingleChips label="Occasion" options={OCCASIONS} value={field.value} onChange={field.onChange} />} />
            <Controller control={control} name="style" render={({ field }) => <SingleChips label="Style" options={STYLES} value={field.value} onChange={field.onChange} />} />
            <Controller control={control} name="rating" render={({ field }) => <RatingInput value={field.value} onChange={field.onChange} label="Your rating" />} />
            <Controller
              control={control}
              name="is_favourite"
              render={({ field }) => (
                <label className="flex min-h-12 cursor-pointer items-center justify-between rounded-xl border border-line bg-surface px-4">
                  <span className="flex items-center gap-3 text-[15px]">
                    <Heart className={cn('size-5', field.value && 'fill-current')} strokeWidth={1.5} aria-hidden />
                    Favourite
                  </span>
                  <input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} className="size-5 accent-[var(--c-ink)]" />
                </label>
              )}
            />
            <Controller control={control} name="tags" render={({ field }) => <TagInput label="Tags" value={field.value} onChange={field.onChange} error={formState.errors.tags?.message} />} />
            <TextArea label="Notes" hint="Optional" error={formState.errors.description?.message} {...register('description')} />
          </form>
        </div>
      </div>

      <ItemPickerSheet
        open={picker !== null}
        onClose={() => setPicker(null)}
        title={picker?.title ?? ''}
        section={picker?.section ?? 'all'}
        items={items}
        categories={categories}
        selectedIds={selectedIds}
        onPick={onPick}
      />
    </FocusScreen>
  )
}

function PieceRow({ label, item, onChange, onRemove }: { label: string; item: ClothingItem; onChange: () => void; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-[var(--radius-photo)] border border-line bg-surface p-2 pr-1">
      <ItemPhoto path={item.thumbnail_path} alt="" className="aspect-[4/5] w-12 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] tracking-[0.06em] text-muted uppercase">{label}</p>
        <p className="truncate text-[15px]">{item.name}</p>
        {item.laundry_status === 'in_laundry' && <p className="text-[12px] text-muted">In laundry</p>}
      </div>
      <button type="button" onClick={onChange} className="flex size-11 items-center justify-center rounded-full active:bg-well" aria-label={`Change ${item.name}`} title="Change">
        <ArrowLeftRight className="size-[18px]" strokeWidth={1.5} aria-hidden />
      </button>
      <button type="button" onClick={onRemove} className="flex size-11 items-center justify-center rounded-full text-muted active:bg-well" aria-label={`Remove ${item.name}`}>
        <X className="size-4" aria-hidden />
      </button>
    </li>
  )
}

function EmptySlot({ label, optional, highlighted, onClick }: { label: string; optional?: boolean; highlighted?: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'flex min-h-16 w-full items-center gap-3 rounded-[var(--radius-photo)] border border-dashed px-4 text-left text-[15px] active:bg-well',
          highlighted ? 'border-ink text-text' : 'border-line text-muted',
        )}
      >
        <span className={cn('flex size-8 items-center justify-center rounded-full', highlighted ? 'bg-ink text-on-ink' : 'bg-well')}>
          <Plus className="size-4" aria-hidden />
        </span>
        <span className="flex-1">{label}</span>
        {optional && <span className="text-sm text-muted">Optional</span>}
      </button>
    </li>
  )
}

/** Choose one option or none (tap the selected chip again to clear). */
function SingleChips({ label, options, value, onChange }: { label: string; options: readonly Option[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">
        {label}
        {value && <span className="ml-2 font-normal text-muted">{labelFor(options, value)}</span>}
      </p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o.value} selected={value === o.value} onClick={() => onChange(value === o.value ? '' : o.value)}>
            {o.label}
          </Chip>
        ))}
      </div>
    </div>
  )
}
