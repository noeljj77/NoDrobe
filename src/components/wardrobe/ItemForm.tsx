import { toDateKey } from '@/features/calendar/calendarGrid'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form'
import { useReportChanges } from '@/hooks/useReportChanges'
import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronDown, Heart, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/app/providers/AuthProvider'
import { Chip, SegmentedControl, TextArea, TextField } from '@/components/common'
import { useCategoryMutations } from '@/features/clothing/hooks'
import { currencySymbol } from '@/constants/currency'
import { suggestItemName } from '@/features/clothing/naming'
import { LAUNDRY_STATUSES, MATERIAL_SUGGESTIONS, OCCASIONS, PATTERNS, SEASONS, STYLES } from '@/features/clothing/options'
import { itemFormSchema, type ItemFormValues } from '@/features/clothing/schema'
import type { CategoryIndex } from '@/features/clothing/types'
import { getColour } from '@/services/colour/palette'
import { cn } from '@/utils/cn'
import { ChipMultiSelect, ChipSingleSelect } from './ChipSelect'
import { CategoryNameSheet } from './CategoryNameSheet'
import { ColourPicker } from './ColourPicker'

interface ItemFormProps {
  id: string
  defaultValues: ItemFormValues
  categories: CategoryIndex
  onSubmit: (values: ItemFormValues) => void | Promise<void>
  /** Known brands for autocomplete. */
  brandSuggestions?: string[]
  /** Colour picked from the photo, shown as a hint. */
  suggestedColour?: string
  /** Rendered above the fields (the photo). */
  header?: ReactNode
  /** Auto-fill the name from colour + type while the user hasn't typed one. */
  suggestName?: boolean
  /** Open "More details" by default (editing). */
  expanded?: boolean
  /** Called with the values as they're edited (to keep a draft). */
  onValuesChange?: (values: ItemFormValues) => void
}

export function ItemForm({
  id,
  defaultValues,
  categories,
  onSubmit,
  brandSuggestions = [],
  suggestedColour,
  header,
  suggestName,
  expanded,
  onValuesChange,
}: ItemFormProps) {
  const form = useForm<ItemFormValues>({ resolver: zodResolver(itemFormSchema), defaultValues })
  const { register, control, handleSubmit, setValue, getFieldState, formState } = form

  useReportChanges(useWatch({ control }) as ItemFormValues, onValuesChange)
  const { errors } = formState
  const { user } = useAuth()
  const { create: createType } = useCategoryMutations()
  const [newTypeOpen, setNewTypeOpen] = useState(false)

  const [categoryId, subcategoryId, primaryColour] = useWatch({
    control,
    name: ['category_id', 'subcategory_id', 'primary_colour'],
  })

  const categoryOptions = useMemo(
    () => categories.topLevel.map((c) => ({ value: c.id, label: c.name })),
    [categories],
  )
  const subOptions = useMemo(
    () => (categories.children.get(categoryId) ?? []).map((c) => ({ value: c.id, label: c.name })),
    [categories, categoryId],
  )

  // Suggest "Navy shirt" until the user types their own name.
  useEffect(() => {
    if (!suggestName || getFieldState('name').isDirty) return
    const sub = categories.byId.get(subcategoryId)
    const suggestion = suggestItemName(getColour(primaryColour)?.label, sub)
    if (suggestion) setValue('name', suggestion, { shouldValidate: formState.isSubmitted })
  }, [suggestName, primaryColour, subcategoryId, categories, setValue, getFieldState, formState.isSubmitted])

  // The save button is always on screen but the field at fault may not be: say what's missing and go there.
  const showProblem = (problems: FieldErrors<ItemFormValues>) => {
    const first = (Object.keys(itemFormSchema.shape) as (keyof ItemFormValues)[])
      .filter((name) => problems[name])
      .sort((a, b) => Number(b === 'category_id') - Number(a === 'category_id') || Number(b === 'subcategory_id') - Number(a === 'subcategory_id'))[0]
    if (!first) return
    toast.error(String(problems[first]?.message ?? 'Check the details and try again.'))
    requestAnimationFrame(() => document.getElementById(id)?.querySelector('[role="alert"], [aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }

  const datalistId = `${id}-brands`
  const materialListId = `${id}-materials`

  return (
    <>
      <form id={id} onSubmit={handleSubmit(onSubmit, showProblem)} noValidate className="flex flex-col gap-7">
        {header}

        <Controller
          control={control}
          name="category_id"
          render={({ field }) => (
            <ChipSingleSelect
              label="Category"
              options={categoryOptions}
              value={field.value}
              error={errors.category_id?.message}
              onChange={(v) => {
                field.onChange(v)
                if (v !== categoryId) setValue('subcategory_id', '')
              }}
            />
          )}
        />

        {categoryId && (
          <Controller
            control={control}
            name="subcategory_id"
            render={({ field }) => (
              <ChipSingleSelect
                label="Type"
                options={subOptions}
                value={field.value}
                onChange={field.onChange}
                error={errors.subcategory_id?.message}
                trailing={
                  <Chip onClick={() => setNewTypeOpen(true)} className="border-dashed text-muted">
                    <Plus className="size-3.5" aria-hidden />
                    New type
                  </Chip>
                }
              />
            )}
          />
        )}

        <Controller
          control={control}
          name="primary_colour"
          render={({ field }) => (
            <ColourPicker
              label="Main colour"
              value={field.value}
              onChange={field.onChange}
              allowNone
              hint={suggestedColour && field.value === suggestedColour ? 'Suggested from the photo' : undefined}
            />
          )}
        />

        <TextField label="Name" placeholder="e.g. White oversized tee" error={errors.name?.message} {...register('name')} />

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

        <details open={expanded} className="group rounded-[var(--radius-photo)] border border-line bg-surface">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
            More details
            <span className="flex items-center gap-2 text-sm font-normal text-muted">
              Optional
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            </span>
          </summary>
          <div className="flex flex-col gap-7 border-t border-line px-4 pt-5 pb-6">
            <Controller
              control={control}
              name="secondary_colour"
              render={({ field }) => <ColourPicker label="Second colour" value={field.value} onChange={field.onChange} allowNone />}
            />

            <div className="grid grid-cols-2 gap-3">
              <TextField label="Brand" list={datalistId} autoCapitalize="words" error={errors.brand?.message} {...register('brand')} />
              <TextField label="Size" autoCapitalize="characters" error={errors.size?.message} {...register('size')} />
            </div>
            <datalist id={datalistId}>
              {brandSuggestions.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>

            <div className="grid grid-cols-2 gap-3">
              <TextField label="Material" list={materialListId} error={errors.material?.message} {...register('material')} />
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-pattern`} className="text-sm font-medium">
                  Pattern
                </label>
                <select
                  id={`${id}-pattern`}
                  className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-text outline-none focus:border-ink"
                  {...register('pattern')}
                >
                  <option value="">Not set</option>
                  {PATTERNS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <datalist id={materialListId}>
              {MATERIAL_SUGGESTIONS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>

            <Controller control={control} name="occasions" render={({ field }) => <ChipMultiSelect label="Occasions" options={OCCASIONS} value={field.value} onChange={field.onChange} />} />
            <Controller control={control} name="style_tags" render={({ field }) => <ChipMultiSelect label="Style" options={STYLES} value={field.value} onChange={field.onChange} />} />
            <Controller control={control} name="seasons" render={({ field }) => <ChipMultiSelect label="Seasons" options={SEASONS} value={field.value} onChange={field.onChange} />} />

            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <TextField
                  label={`Price (${currencySymbol()})`}
                  inputMode="decimal"
                  placeholder="1499"
                  error={errors.purchase_price?.message}
                  {...register('purchase_price')}
                />
              </div>
              <TextField label="Bought on" type="date" max={toDateKey(new Date())} error={errors.purchase_date?.message} {...register('purchase_date')} />
            </div>

            <Controller
              control={control}
              name="laundry_status"
              render={({ field }) => (
                <div>
                  <p className="mb-2 text-sm font-medium">Laundry</p>
                  <SegmentedControl label="Laundry status" value={field.value} options={LAUNDRY_STATUSES} onChange={field.onChange} />
                </div>
              )}
            />

            <TextArea label="Description" error={errors.description?.message} {...register('description')} />
            <TextArea label="Personal notes" hint="Fit, care, what it goes with…" error={errors.notes?.message} {...register('notes')} />
          </div>
        </details>
      </form>
      <CategoryNameSheet
        open={newTypeOpen}
        onClose={() => setNewTypeOpen(false)}
        title={`New type in ${categories.byId.get(categoryId)?.name ?? 'this category'}`}
        submitLabel="Add type"
        onSubmit={async (name) => {
          if (!user || !categoryId) return
          const created = await createType.mutateAsync({ parentId: categoryId, name, userId: user.id })
          setValue('subcategory_id', created.id, { shouldValidate: formState.isSubmitted })
          toast.success(`Added “${created.name}”`)
        }}
      />
    </>
  )
}
