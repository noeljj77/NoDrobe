import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/common'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { PhotoCropper } from '@/components/wardrobe/PhotoCropper'
import { PhotoPicker } from '@/components/wardrobe/PhotoPicker'
import { ItemForm } from '@/components/wardrobe/ItemForm'
import { useAuth } from '@/app/providers/AuthProvider'
import { createClothingItem } from '@/features/clothing/api'
import { facetValues } from '@/features/clothing/filters'
import { clothingKeys, useCacheItem, useCategories, useClothingItems } from '@/features/clothing/hooks'
import { EMPTY_ITEM_FORM, toItemPayload, type ItemFormValues } from '@/features/clothing/schema'
import { usePhotoStep } from '@/features/clothing/usePhotoStep'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

const FORM_ID = 'add-item-form'

export function AddItemPage() {
  useDocumentTitle('Add clothing')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user } = useAuth()
  const qc = useQueryClient()
  const cacheItem = useCacheItem()
  const { index: categories, isPending: categoriesLoading } = useCategories()
  const { data: items = [] } = useClothingItems()
  const photoStep = usePhotoStep()
  const [progress, setProgress] = useState<number | null>(null)

  const brands = useMemo(() => facetValues(items).brands, [items])
  const presetCategory = categories.bySlug.get(params.get('section') ?? '')?.id ?? ''
  const suggestedColour = photoStep.photo?.colours[0]

  const defaults: ItemFormValues = useMemo(
    () => ({ ...EMPTY_ITEM_FORM, category_id: presetCategory, primary_colour: suggestedColour ?? '' }),
    [presetCategory, suggestedColour],
  )

  const close = () => {
    if (photoStep.photo && !window.confirm('Discard this item? The photo and details will be lost.')) return
    navigate(-1)
  }

  const onSubmit = async (values: ItemFormValues) => {
    if (!user || !photoStep.photo) return
    setProgress(0)
    try {
      const item = await createClothingItem({
        userId: user.id,
        values: toItemPayload(values),
        photo: photoStep.photo,
        onProgress: setProgress,
      })
      cacheItem(item)
      void qc.invalidateQueries({ queryKey: clothingKeys.list() })
      toast.success(`${item.name} added to your wardrobe`, {
        action: { label: 'Add another', onClick: () => navigate('/wardrobe/new') },
      })
      navigate('/wardrobe', { replace: true })
    } catch (e) {
      setProgress(null)
      toast.error(e instanceof Error ? e.message : "Couldn't save this item. Try again.")
    }
  }

  const saving = progress !== null
  const saveLabel = saving ? (progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : 'Saving…') : 'Save to wardrobe'

  return (
    <FocusScreen
      title="Add clothing"
      onClose={close}
      closeLabel="Cancel"
      footer={
        photoStep.photo ? (
          <Button type="submit" form={FORM_ID} size="lg" fullWidth loading={saving}>
            {saveLabel}
          </Button>
        ) : undefined
      }
    >
      {!photoStep.photo ? (
        <section className="pt-4">
          <h2 className="font-display text-[2rem] leading-tight tracking-[-0.02em]">Start with a photo</h2>
          <p className="mt-2 mb-8 max-w-[38ch] text-[15px] leading-relaxed text-muted">
            Lay the piece flat or hang it against a plain wall, in daylight if you can. You'll frame it next.
          </p>
          <PhotoPicker onPick={photoStep.pick} />
        </section>
      ) : (
        <ItemForm
          id={FORM_ID}
          defaultValues={defaults}
          categories={categories}
          onSubmit={onSubmit}
          brandSuggestions={brands}
          suggestedColour={suggestedColour}
          suggestName
          header={
            <div className="flex items-end gap-4">
              <img
                src={photoStep.previewUrl ?? undefined}
                alt="Selected clothing photo"
                className="aspect-[4/5] w-32 rounded-[var(--radius-photo)] bg-well object-cover"
              />
              <div className="flex-1 pb-1">
                <p className="mb-2 text-sm text-muted">Not quite right?</p>
                <PhotoPicker variant="compact" onPick={photoStep.pick} />
              </div>
            </div>
          }
        />
      )}

      {categoriesLoading && photoStep.photo && <p className="mt-4 text-sm text-muted">Loading categories…</p>}

      {photoStep.file && (
        <PhotoCropper
          file={photoStep.file}
          busy={photoStep.processing}
          onCancel={photoStep.cancelCrop}
          onConfirm={(crop, rotation) => void photoStep.confirmCrop(crop, rotation)}
        />
      )}
    </FocusScreen>
  )
}
