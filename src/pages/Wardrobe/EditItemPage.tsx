import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink, EmptyState } from '@/components/common'
import { DraftRestoredNotice, OfflineSaveHint } from '@/components/layout/DraftNotices'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { PageSkeleton } from '@/components/layout/PageSkeleton'
import { ItemForm } from '@/components/wardrobe/ItemForm'
import { PhotoCropper } from '@/components/wardrobe/PhotoCropper'
import { PhotoSlot } from '@/components/wardrobe/PhotoSlot'
import { saveClothingItemEdits } from '@/features/clothing/api'
import { facetValues } from '@/features/clothing/filters'
import { useCacheItem, useCategories, useClothingItem, useClothingItems } from '@/features/clothing/hooks'
import { itemToFormValues, toItemPayload, type ItemFormValues } from '@/features/clothing/schema'
import { usePhotoStep } from '@/features/clothing/usePhotoStep'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'
import { sameValues } from '@/utils/sameValues'
import { useRestorableDraft } from '@/hooks/useFormDraft'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { markScreen } from '@/utils/currentScreen'
import { reportProblem } from '@/services/problems/report'

const FORM_ID = 'edit-item-form'

export function EditItemPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const goBack = useGoBack(`/wardrobe/${id}`)
  const { data: item, isPending } = useClothingItem(id)
  useDocumentTitle(item ? `Edit ${item.name}` : 'Edit item')
  const { index: categories, isPending: categoriesPending } = useCategories()
  const { data: items = [] } = useClothingItems()
  const cacheItem = useCacheItem()
  const photoStep = usePhotoStep({ autoCutout: true })
  const backStep = usePhotoStep({ autoCutout: true })
  const [removePhoto, setRemovePhoto] = useState(false)
  const [removeBack, setRemoveBack] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)

  const brands = useMemo(() => facetValues(items).brands, [items])
  const online = useOnlineStatus()
  // Unsaved edits (and a new photo) are kept on the phone until saved or cancelled.
  const draft = useRestorableDraft<ItemFormValues>(`item:${id}`, photoStep.restore, backStep.restore)
  const { save: saveDraft } = draft
  const newPhoto = photoStep.choice
  const newBack = backStep.choice
  const latest = useRef<ItemFormValues | null>(null)
  const onValuesChange = useCallback(
    (values: ItemFormValues) => {
      latest.current = values
      saveDraft({ values, photo: newPhoto, backPhoto: newBack })
    },
    [saveDraft, newPhoto, newBack],
  )
  const defaults = useMemo(() => (item ? itemToFormValues(item) : null), [item])

  if (isPending || categoriesPending || !draft.ready) return <PageSkeleton />
  if (!item || !defaults) {
    return (
      <FocusScreen title="Edit item" onClose={() => navigate('/wardrobe')}>
        <EmptyState title="This item no longer exists" description="It may have been deleted." action={<ButtonLink to="/wardrobe">Back to wardrobe</ButtonLink>} />
      </FocusScreen>
    )
  }

  const onSubmit = async (values: ItemFormValues) => {
    const front = photoStep.settle()
    const back = backStep.settle()
    setProgress(0)
    const stillHere = markScreen()
    try {
      const updated = await saveClothingItemEdits({
        item,
        values: toItemPayload(values),
        photo: front ?? (removePhoto ? 'remove' : null),
        backPhoto: back ?? (removeBack ? 'remove' : null),
        onProgress: setProgress,
      })
      cacheItem(updated)
      void draft.clear() // saved: never wait for the phone's own storage
      toast.success('Changes saved')
      if (stillHere()) goBack()
    } catch (e) {
      reportProblem('edit piece: not saved', e)
      setProgress(null)
      toast.error(e instanceof Error ? e.message : "Couldn't save changes. Try again.")
    }
  }

  const saving = progress !== null
  const label = saving ? (progress < 1 && (photoStep.photo || backStep.photo) ? `Uploading… ${Math.round(progress * 100)}%` : 'Saving…') : 'Save changes'

  return (
    <FocusScreen
      title="Edit item"
      onClose={() => {
        const changed = !!newPhoto || !!newBack || removePhoto || removeBack || !sameValues(latest.current ?? draft.values ?? defaults, defaults)
        if (changed && !window.confirm('Discard your changes?')) return
        void draft.clear()
        goBack()
      }}
      closeLabel="Cancel"
      footer={
        <>
          <OfflineSaveHint />
          <Button type="submit" form={FORM_ID} size="lg" fullWidth loading={saving} disabled={!online}>
            {online ? label : 'Connect to save'}
          </Button>
        </>
      }
    >
      {draft.restored && (
        <DraftRestoredNotice
          onStartOver={() => {
            photoStep.clear()
            backStep.clear()
            draft.startOver()
          }}
        />
      )}
      <ItemForm
        key={draft.restored ? 'draft' : 'saved'}
        id={FORM_ID}
        defaultValues={draft.values ?? defaults}
        onValuesChange={onValuesChange}
        categories={categories}
        onSubmit={onSubmit}
        brandSuggestions={brands}
        expanded
        header={
          <div className="grid grid-cols-2 gap-3">
            <PhotoSlot
              side="front"
              step={photoStep}
              name={item.name}
              stored={{ full: item.image_path, thumb: item.thumbnail_path, original: item.original_image_path ?? null }}
              removed={removePhoto}
              onPick={(f) => {
                setRemovePhoto(false)
                photoStep.pick(f)
              }}
              onRemove={() => {
                photoStep.clear()
                setRemovePhoto(true)
              }}
              onUndoRemove={() => setRemovePhoto(false)}
            />
            <PhotoSlot
              side="back"
              step={backStep}
              name={item.name}
              stored={{ full: item.back_image_path ?? null, thumb: item.back_thumbnail_path ?? null, original: item.back_original_image_path ?? null }}
              removed={removeBack}
              onPick={(f) => {
                setRemoveBack(false)
                backStep.pick(f)
              }}
              onRemove={() => {
                backStep.clear()
                setRemoveBack(true)
              }}
              onUndoRemove={() => setRemoveBack(false)}
            />
          </div>
        }
      />
      {photoStep.cropper && <PhotoCropper {...photoStep.cropper} title="Frame the front" />}
      {!photoStep.cropper && backStep.cropper && <PhotoCropper {...backStep.cropper} title="Frame the back" />}
    </FocusScreen>
  )
}
