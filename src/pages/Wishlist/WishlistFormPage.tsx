import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink, EmptyState } from '@/components/common'
import { DraftRestoredNotice, OfflineSaveHint } from '@/components/layout/DraftNotices'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { PageSkeleton } from '@/components/layout/PageSkeleton'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { PhotoCropper } from '@/components/wardrobe/PhotoCropper'
import { PhotoPicker } from '@/components/wardrobe/PhotoPicker'
import { WishlistForm } from '@/components/wishlist/WishlistForm'
import { useAuth } from '@/app/providers/AuthProvider'
import { facetValues } from '@/features/clothing/filters'
import { useCategories, useClothingItems } from '@/features/clothing/hooks'
import { usePhotoStep } from '@/features/clothing/usePhotoStep'
import { createWishlistItem, saveWishlistEdits } from '@/features/wishlist/api'
import { useCacheWishlistItem, useWishlist, useWishlistItem } from '@/features/wishlist/hooks'
import { EMPTY_WISHLIST_FORM, toWishlistPayload, wishlistToFormValues, type WishlistFormValues } from '@/features/wishlist/wishlist'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'
import { sameValues } from '@/utils/sameValues'
import { useRestorableDraft } from '@/hooks/useFormDraft'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import type { Draft } from '@/services/offline/drafts'
import { getWishlistItem } from '@/features/wishlist/api'
import { markScreen } from '@/utils/currentScreen'
import { reportProblem } from '@/services/problems/report'

const FORM_ID = 'wishlist-form'

/** An entry that was being saved when the app was closed or reloaded: did it get there? */
const findSaved = async (d: Draft<WishlistFormValues>) => (d.saveId ? (await getWishlistItem(d.saveId))?.name : null)

/** Add (wishlist/new) or edit (wishlist/:id/edit) a wishlist entry. */
export function WishlistFormPage() {
  const { id } = useParams()
  const editing = !!id
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data: entry, isPending: entryPending } = useWishlistItem(id)
  useDocumentTitle(editing ? `Edit ${entry?.name ?? 'wishlist item'}` : 'Add to wishlist')
  const { index: categories, isPending: categoriesPending } = useCategories()
  const { data: items = [] } = useClothingItems()
  const { data: wishlist = [] } = useWishlist()
  const cache = useCacheWishlistItem()
  const photoStep = usePhotoStep()
  const [removePhoto, setRemovePhoto] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  // Kept when saving is tried again: a lost reply must not add the entry twice.
  const newId = useRef<string | null>(null)

  const goBack = useGoBack(id ? `/wishlist/${id}` : '/wishlist')

  const brands = useMemo(
    () => [...new Set([...facetValues(items).brands, ...wishlist.flatMap((e) => (e.brand ? [e.brand] : []))])].sort(),
    [items, wishlist],
  )
  const defaults = useMemo(() => (entry ? wishlistToFormValues(entry) : EMPTY_WISHLIST_FORM), [entry])
  const online = useOnlineStatus()
  // Unfinished input (and a chosen photo) is kept on the phone until saved or cancelled.
  const draft = useRestorableDraft<WishlistFormValues>(id ? `wishlist:${id}` : 'wishlist:new', photoStep.restore, undefined, id ? undefined : findSaved)
  const latest = useRef<WishlistFormValues | null>(null)
  const { save: saveDraft, saveId: restoredId } = draft
  const newPhoto = photoStep.photo
  const onValuesChange = useCallback(
    (values: WishlistFormValues) => {
      latest.current = values
      saveDraft({ values, photo: newPhoto, saveId: newId.current ?? restoredId })
    },
    [saveDraft, newPhoto, restoredId],
  )
  useEffect(() => {
    if (newPhoto) saveDraft({ values: latest.current ?? draft.values ?? defaults, photo: newPhoto, saveId: newId.current ?? restoredId })
  }, [newPhoto, saveDraft, draft.values, defaults, restoredId])

  if (categoriesPending || (editing && entryPending) || !draft.ready) return <PageSkeleton />
  if (editing && !entry) {
    return (
      <FocusScreen title="Edit wishlist item" onClose={() => navigate('/wishlist')}>
        <EmptyState title="This wishlist item no longer exists" description="It may have been deleted." action={<ButtonLink to="/wishlist">Back to wishlist</ButtonLink>} />
      </FocusScreen>
    )
  }

  const close = () => {
    const changed = !!photoStep.photo || removePhoto || !sameValues(latest.current ?? draft.values ?? defaults, defaults)
    if (changed && !window.confirm(editing ? 'Discard your changes?' : 'Discard this wishlist item?')) return
    void draft.clear()
    goBack()
  }

  const onSubmit = async (values: WishlistFormValues) => {
    if (!user) return
    setProgress(0)
    const stillHere = markScreen()
    const id = (newId.current ??= restoredId ?? crypto.randomUUID())
    if (!entry) await draft.sending({ values, photo: photoStep.photo, saveId: id })
    try {
      const saved = entry
        ? await saveWishlistEdits({ entry, values: toWishlistPayload(values), photo: photoStep.photo ?? (removePhoto ? 'remove' : null), onProgress: setProgress })
        : await createWishlistItem({ id, userId: user.id, values: toWishlistPayload(values), photo: photoStep.photo, onProgress: setProgress })
      cache(saved)
      await draft.clear()
      toast.success(entry ? 'Changes saved' : `${saved.name} added to your wishlist`)
      if (stillHere()) goBack()
    } catch (e) {
      draft.resume()
      reportProblem('wishlist: not saved', e)
      setProgress(null)
      toast.error(e instanceof Error ? e.message : "Couldn't save. Try again.")
    }
  }

  const saving = progress !== null
  const saveLabel = saving
    ? photoStep.photo && progress < 1
      ? `Uploading… ${Math.round(progress * 100)}%`
      : 'Saving…'
    : editing
      ? 'Save changes'
      : 'Add to wishlist'
  const currentPhoto = entry && !removePhoto ? entry.thumbnail_path : null

  return (
    <FocusScreen
      title={editing ? 'Edit wishlist item' : 'Add to wishlist'}
      onClose={close}
      closeLabel="Cancel"
      footer={
        <>
          <OfflineSaveHint />
          <Button type="submit" form={FORM_ID} size="lg" fullWidth loading={saving} disabled={!online}>
            {online ? saveLabel : 'Connect to save'}
          </Button>
        </>
      }
    >
      {draft.restored && (
        <DraftRestoredNotice
          onStartOver={() => {
            photoStep.clear()
            latest.current = null
            newId.current = null
            draft.startOver()
          }}
        />
      )}
      <WishlistForm
        key={`${entry?.id ?? 'new'}-${draft.restored ? 'draft' : 'saved'}`}
        id={FORM_ID}
        defaultValues={draft.values ?? defaults}
        onValuesChange={onValuesChange}
        categories={categories}
        onSubmit={onSubmit}
        brandSuggestions={brands}
        header={
          <div className="flex items-end gap-4">
            {photoStep.previewUrl ? (
              <img src={photoStep.previewUrl} alt="Selected photo" className="aspect-[4/5] w-28 shrink-0 rounded-[var(--radius-photo)] object-cover" />
            ) : (
              <ItemPhoto path={currentPhoto} alt={entry?.name ?? 'No photo yet'} className="aspect-[4/5] w-28 shrink-0 rounded-[var(--radius-photo)]" />
            )}
            <div className="flex-1 pb-1">
              <p className="mb-2 text-sm text-muted">
                {photoStep.photo ? 'New photo selected' : currentPhoto ? 'Replace photo' : 'Photo (optional): a screenshot from the shop works'}
              </p>
              <PhotoPicker
                variant="compact"
                onPick={(f) => {
                  setRemovePhoto(false)
                  photoStep.pick(f)
                }}
              />
              {(currentPhoto || photoStep.photo) && (
                <button
                  type="button"
                  className="mt-2 h-9 text-sm text-danger"
                  onClick={() => {
                    photoStep.clear()
                    if (entry?.image_path) setRemovePhoto(true)
                  }}
                >
                  Remove photo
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
