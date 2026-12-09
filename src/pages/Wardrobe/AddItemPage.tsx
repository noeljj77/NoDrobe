import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/common'
import { ImageDown } from 'lucide-react'
import { DraftRestoredNotice, OfflineSaveHint } from '@/components/layout/DraftNotices'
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
import { linkConvertedItem } from '@/features/wishlist/api'
import { useCacheWishlistItem, useWishlistItem } from '@/features/wishlist/hooks'
import { toItemPrefill } from '@/features/wishlist/wishlist'
import { getSignedUrl } from '@/services/storage/signedUrls'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useFormDraft } from '@/hooks/useFormDraft'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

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
  // Moving a bought wishlist entry into the wardrobe: prefill from it and link it afterwards.
  const fromWishlistId = params.get('fromWishlist') ?? undefined
  const { data: fromWishlist } = useWishlistItem(fromWishlistId)
  const online = useOnlineStatus()
  // Unfinished input (and the chosen photo) is kept on the phone until saved or discarded.
  const draft = useFormDraft<ItemFormValues>(fromWishlistId ? `item:from-wishlist:${fromWishlistId}` : 'item:new')
  const [restored, setRestored] = useState<'pending' | 'yes' | 'no'>('pending')
  const [restoredValues, setRestoredValues] = useState<ItemFormValues | null>(null)
  const latest = useRef<ItemFormValues | null>(null)
  const cacheWishlistItem = useCacheWishlistItem()
  const [loadingWishlistPhoto, setLoadingWishlistPhoto] = useState(false)

  const loadWishlistPhoto = async () => {
    if (!fromWishlist?.image_path) return
    setLoadingWishlistPhoto(true)
    try {
      const response = await fetch(await getSignedUrl(fromWishlist.image_path))
      if (!response.ok) throw new Error()
      await photoStep.fromBlob(await response.blob())
    } catch {
      toast.error("Couldn't load the wishlist photo. Choose one instead.")
    } finally {
      setLoadingWishlistPhoto(false)
    }
  }

  const brands = useMemo(() => facetValues(items).brands, [items])
  const presetCategory = categories.bySlug.get(params.get('section') ?? '')?.id ?? ''
  const suggestedColour = photoStep.photo?.colours[0]

  const defaults: ItemFormValues = useMemo(() => {
    if (fromWishlist) {
      const prefill = toItemPrefill(fromWishlist, categories)
      return { ...prefill, primary_colour: prefill.primary_colour || (suggestedColour ?? '') }
    }
    return { ...EMPTY_ITEM_FORM, category_id: presetCategory, primary_colour: suggestedColour ?? '' }
  }, [fromWishlist, categories, presetCategory, suggestedColour])

  // Put back an unfinished item once, when the page opens (state set during render, guarded).
  if (draft.loaded && restored === 'pending') {
    if (draft.draft?.photo) {
      photoStep.restore(draft.draft.photo)
      setRestoredValues(draft.draft.values)
      setRestored('yes')
    } else setRestored('no')
  }

  // Keep the photo as soon as it's chosen, with whatever has been typed so far.
  const { save: saveDraft } = draft
  useEffect(() => {
    if (restored !== 'pending' && photoStep.photo) saveDraft({ values: latest.current ?? restoredValues ?? defaults, photo: photoStep.photo })
  }, [photoStep.photo, restored, saveDraft, defaults, restoredValues])
  const photo = photoStep.photo
  const onValuesChange = useCallback(
    (values: ItemFormValues) => {
      latest.current = values
      if (photo) saveDraft({ values, photo })
    },
    [saveDraft, photo],
  )

  const startOver = () => {
    void draft.clear()
    latest.current = null
    setRestoredValues(null)
    photoStep.clear()
    setRestored('no')
  }

  const close = () => {
    if (photoStep.photo && !window.confirm('Discard this item? The photo and details will be lost.')) return
    void draft.clear()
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
      await draft.clear()
      if (fromWishlist) {
        try {
          cacheWishlistItem(await linkConvertedItem(fromWishlist, item.id))
        } catch {
          // The piece is saved; only the wishlist link failed. Not worth blocking on.
        }
        toast.success(`${item.name} is now in your wardrobe`)
        navigate(`/wardrobe/${item.id}`, { replace: true })
        return
      }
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
          <>
            <OfflineSaveHint />
            <Button type="submit" form={FORM_ID} size="lg" fullWidth loading={saving} disabled={!online}>
              {online ? saveLabel : 'Connect to save'}
            </Button>
          </>
        ) : undefined
      }
    >
      {restored === 'pending' ? null : !photoStep.photo ? (
        <section className="pt-4">
          <h2 className="font-display text-[2rem] leading-tight tracking-[-0.02em]">
            {fromWishlist ? 'Add a photo' : 'Start with a photo'}
          </h2>
          <p className="mt-2 mb-8 max-w-[38ch] text-[15px] leading-relaxed text-muted">
            {fromWishlist
              ? `Use the photo from your wishlist, or take one of the ${fromWishlist.name.toLowerCase()} you bought.`
              : "Lay the piece flat or hang it against a plain wall, in daylight if you can. You'll frame it next."}
          </p>
          {fromWishlist?.image_path && (
            <Button
              variant="secondary"
              fullWidth
              className="mb-4"
              icon={<ImageDown className="size-4" />}
              loading={loadingWishlistPhoto || photoStep.processing}
              onClick={() => void loadWishlistPhoto()}
            >
              Use the wishlist photo
            </Button>
          )}
          <PhotoPicker onPick={photoStep.pick} />
        </section>
      ) : (
        <ItemForm
          key={restored}
          id={FORM_ID}
          defaultValues={restoredValues ?? defaults}
          onValuesChange={onValuesChange}
          categories={categories}
          onSubmit={onSubmit}
          brandSuggestions={brands}
          suggestedColour={suggestedColour}
          suggestName={!fromWishlist}
          header={
            <div>
            {restored === 'yes' && <DraftRestoredNotice onStartOver={startOver} />}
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
