import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink, EmptyState } from '@/components/common'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { PageSkeleton } from '@/components/layout/PageSkeleton'
import { ItemForm } from '@/components/wardrobe/ItemForm'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { PhotoCropper } from '@/components/wardrobe/PhotoCropper'
import { PhotoPicker } from '@/components/wardrobe/PhotoPicker'
import { saveClothingItemEdits } from '@/features/clothing/api'
import { facetValues } from '@/features/clothing/filters'
import { useCacheItem, useCategories, useClothingItem, useClothingItems } from '@/features/clothing/hooks'
import { itemToFormValues, toItemPayload, type ItemFormValues } from '@/features/clothing/schema'
import { usePhotoStep } from '@/features/clothing/usePhotoStep'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

const FORM_ID = 'edit-item-form'

export function EditItemPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data: item, isPending } = useClothingItem(id)
  useDocumentTitle(item ? `Edit ${item.name}` : 'Edit item')
  const { index: categories, isPending: categoriesPending } = useCategories()
  const { data: items = [] } = useClothingItems()
  const cacheItem = useCacheItem()
  const photoStep = usePhotoStep()
  const [removePhoto, setRemovePhoto] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)

  const brands = useMemo(() => facetValues(items).brands, [items])
  const defaults = useMemo(() => (item ? itemToFormValues(item) : null), [item])

  if (isPending || categoriesPending) return <PageSkeleton />
  if (!item || !defaults) {
    return (
      <FocusScreen title="Edit item" onClose={() => navigate('/wardrobe')}>
        <EmptyState title="This item no longer exists" description="It may have been deleted." action={<ButtonLink to="/wardrobe">Back to wardrobe</ButtonLink>} />
      </FocusScreen>
    )
  }

  const onSubmit = async (values: ItemFormValues) => {
    setProgress(0)
    try {
      const updated = await saveClothingItemEdits({
        item,
        values: toItemPayload(values),
        photo: photoStep.photo ?? (removePhoto ? 'remove' : null),
        onProgress: setProgress,
      })
      cacheItem(updated)
      toast.success('Changes saved')
      navigate(`/wardrobe/${item.id}`, { replace: true })
    } catch (e) {
      setProgress(null)
      toast.error(e instanceof Error ? e.message : "Couldn't save changes. Try again.")
    }
  }

  const saving = progress !== null
  const label = saving ? (progress < 1 && photoStep.photo ? `Uploading… ${Math.round(progress * 100)}%` : 'Saving…') : 'Save changes'

  return (
    <FocusScreen
      title="Edit item"
      onClose={() => navigate(-1)}
      closeLabel="Cancel"
      footer={
        <Button type="submit" form={FORM_ID} size="lg" fullWidth loading={saving}>
          {label}
        </Button>
      }
    >
      <ItemForm
        id={FORM_ID}
        defaultValues={defaults}
        categories={categories}
        onSubmit={onSubmit}
        brandSuggestions={brands}
        expanded
        header={
          <div className="flex items-end gap-4">
            {photoStep.previewUrl ? (
              <img src={photoStep.previewUrl} alt="New photo" className="aspect-[4/5] w-32 rounded-[var(--radius-photo)] object-cover" />
            ) : (
              <ItemPhoto
                path={removePhoto ? null : item.thumbnail_path}
                alt={item.name}
                className="aspect-[4/5] w-32 shrink-0 rounded-[var(--radius-photo)]"
              />
            )}
            <div className="flex-1 pb-1">
              <p className="mb-2 text-sm text-muted">{photoStep.photo ? 'New photo selected' : 'Replace photo'}</p>
              <PhotoPicker
                variant="compact"
                onPick={(f) => {
                  setRemovePhoto(false)
                  photoStep.pick(f)
                }}
              />
              {(item.image_path || photoStep.photo) && !removePhoto && (
                <button
                  type="button"
                  className="mt-2 h-9 text-sm text-danger"
                  onClick={() => {
                    photoStep.clear()
                    setRemovePhoto(true)
                  }}
                >
                  Remove photo
                </button>
              )}
              {removePhoto && (
                <button type="button" className="mt-2 h-9 text-sm text-muted underline" onClick={() => setRemovePhoto(false)}>
                  Keep current photo
                </button>
              )}
            </div>
          </div>
        }
      />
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
