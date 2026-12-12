import { useMemo, useState, type ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useReportChanges } from '@/hooks/useReportChanges'
import { zodResolver } from '@hookform/resolvers/zod'
import { Chip, SegmentedControl, TextArea, TextField } from '@/components/common'
import { ColourPicker } from '@/components/wardrobe/ColourPicker'
import { currencySymbol } from '@/constants/currency'
import type { CategoryIndex } from '@/features/clothing/types'
import { PRIORITIES, splitCategory, wishlistFormSchema, type WishlistFormValues } from '@/features/wishlist/wishlist'

interface WishlistFormProps {
  id: string
  defaultValues: WishlistFormValues
  categories: CategoryIndex
  onSubmit: (values: WishlistFormValues) => void | Promise<void>
  brandSuggestions?: string[]
  /** The photo controls, above the fields. */
  header?: ReactNode
  /** Called with the values as they're edited (to keep a draft). */
  onValuesChange?: (values: WishlistFormValues) => void
}

/** Everything but the name is optional: a wishlist entry is a note to self. */
export function WishlistForm({ id, defaultValues, categories, onSubmit, brandSuggestions = [], header, onValuesChange }: WishlistFormProps) {
  const { register, control, handleSubmit, setValue, formState } = useForm<WishlistFormValues>({
    resolver: zodResolver(wishlistFormSchema),
    defaultValues,
  })
  const { errors } = formState
  useReportChanges(useWatch({ control }) as WishlistFormValues, onValuesChange)
  // The stored category is the most specific one picked: a type, or just a section.
  const initial = useMemo(() => splitCategory(defaultValues.category_id || null, categories), [defaultValues.category_id, categories])
  const [section, setSection] = useState(initial.section)
  const [type, setType] = useState(initial.type)
  const types = categories.children.get(section) ?? []

  const pick = (nextSection: string, nextType: string) => {
    setSection(nextSection)
    setType(nextType)
    setValue('category_id', nextType || nextSection, { shouldDirty: true })
  }

  return (
    <form id={id} onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-7">
      {header}

      <TextField label="Name" placeholder="e.g. White linen shirt" autoCapitalize="sentences" error={errors.name?.message} {...register('name')} />

      <TextField
        label="Link"
        type="url"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        placeholder="Paste the shop's page"
        hint="Optional. Opens the shop's page from your wishlist."
        error={errors.product_url?.message}
        {...register('product_url')}
      />

      <TextField
        label={`Price (${currencySymbol()})`}
        inputMode="decimal"
        placeholder="About how much?"
        error={errors.estimated_price?.message}
        {...register('estimated_price')}
      />

      <Controller
        control={control}
        name="priority"
        render={({ field }) => (
          <div>
            <p className="mb-2 text-[15px] font-medium">Priority</p>
            <SegmentedControl label="Priority" value={field.value} options={PRIORITIES} onChange={field.onChange} />
          </div>
        )}
      />

      <div>
        <p className="mb-2 text-[15px] font-medium" id={`${id}-section`}>
          Category <span className="font-normal text-muted">(optional)</span>
        </p>
        <div role="radiogroup" aria-labelledby={`${id}-section`} className="flex flex-wrap gap-2">
          {categories.topLevel.map((c) => (
            <Chip
              key={c.id}
              role="radio"
              aria-checked={section === c.id}
              aria-pressed={undefined}
              selected={section === c.id}
              onClick={() => (section === c.id ? pick('', '') : pick(c.id, ''))}
            >
              {c.name}
            </Chip>
          ))}
        </div>
      </div>

      {types.length > 0 && (
        <div>
          <p className="mb-2 text-[15px] font-medium" id={`${id}-type`}>
            Type <span className="font-normal text-muted">(optional)</span>
          </p>
          <div role="radiogroup" aria-labelledby={`${id}-type`} className="flex flex-wrap gap-2">
            {types.map((c) => (
              <Chip
                key={c.id}
                role="radio"
                aria-checked={type === c.id}
                aria-pressed={undefined}
                selected={type === c.id}
                onClick={() => pick(section, type === c.id ? '' : c.id)}
              >
                {c.name}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <Controller
        control={control}
        name="colour"
        render={({ field }) => <ColourPicker label="Colour" value={field.value} onChange={field.onChange} allowNone />}
      />

      <TextField label="Brand" list={`${id}-brands`} autoCapitalize="words" error={errors.brand?.message} {...register('brand')} />
      <datalist id={`${id}-brands`}>
        {brandSuggestions.map((b) => (
          <option key={b} value={b} />
        ))}
      </datalist>

      <TextArea label="Notes" hint="Size, alternatives, what it would go with…" error={errors.notes?.message} {...register('notes')} />
    </form>
  )
}
