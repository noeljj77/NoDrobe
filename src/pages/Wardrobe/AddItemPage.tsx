import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/common'
import { ImageDown, Images } from 'lucide-react'
import { DraftRestoredNotice, OfflineSaveHint } from '@/components/layout/DraftNotices'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { PhotoCropper } from '@/components/wardrobe/PhotoCropper'
import { PhotoPicker } from '@/components/wardrobe/PhotoPicker'
import { PhotoSlot } from '@/components/wardrobe/PhotoSlot'
import { ItemForm } from '@/components/wardrobe/ItemForm'
import { useAuth } from '@/app/providers/AuthProvider'
import { createClothingItem, getClothingItem } from '@/features/clothing/api'
import { facetValues } from '@/features/clothing/filters'
import { clothingKeys, useCacheItem, useCategories, useClothingItems } from '@/features/clothing/hooks'
import { EMPTY_ITEM_FORM, toItemPayload, type ItemFormValues } from '@/features/clothing/schema'
import { usePhotoStep } from '@/features/clothing/usePhotoStep'
import { batchCount, batchForm, claimBatchEntry, nextBatchEntry, releaseBatchEntry, removeBatchEntry } from '@/features/clothing/batch'
import { linkConvertedItem } from '@/features/wishlist/api'
import { useCacheWishlistItem, useWishlistItem } from '@/features/wishlist/hooks'
import { toItemPrefill } from '@/features/wishlist/wishlist'
import { getSignedUrl } from '@/services/storage/signedUrls'
import { fetchPhotoBytes } from '@/services/storage/upload'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'
import { useFormDraft } from '@/hooks/useFormDraft'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import type { Draft } from '@/services/offline/drafts'
import { markScreen } from '@/utils/currentScreen'
import { reportProblem } from '@/services/problems/report'

const FORM_ID = 'add-item-form'

/** A piece that was being saved when the app was closed or reloaded: did it get there? */
const findSaved = async (d: Draft<ItemFormValues>) => (d.saveId ? (await getClothingItem(d.saveId))?.name : null)

export function AddItemPage() {
  const [params] = useSearchParams()
  // Each of several photos is its own form: going on to the next one starts fresh.
  return <AddItem key={params.get('batch') ?? ''} />
}

function AddItem() {
  useDocumentTitle('Add clothing')
  const navigate = useNavigate()
  const goBack = useGoBack('/wardrobe')
  const [params] = useSearchParams()
  const { user } = useAuth()
  const qc = useQueryClient()
  const cacheItem = useCacheItem()
  const { index: categories, isPending: categoriesLoading } = useCategories()
  const { data: items = [] } = useClothingItems()
  // The background is removed automatically; the owner can switch back to the original.
  const photoStep = usePhotoStep({ autoCutout: true })
  const backStep = usePhotoStep({ autoCutout: true })
  const [progress, setProgress] = useState<number | null>(null)
  // Kept when saving is tried again (a lost reply must not add the piece twice), new for the next piece.
  const itemId = useRef<string | null>(null)
  // Moving a bought wishlist entry into the wardrobe: prefill from it and link it afterwards.
  const fromWishlistId = params.get('fromWishlist') ?? undefined
  const { data: fromWishlist } = useWishlistItem(fromWishlistId)
  const online = useOnlineStatus()
  // One of several photos picked at once (prepared on the "Add several" screen).
  const batchId = fromWishlistId ? undefined : (params.get('batch') ?? undefined)
  // Unfinished input (and the chosen photo) is kept on the phone until saved or discarded.
  const draft = useFormDraft<ItemFormValues>(
    fromWishlistId ? `item:from-wishlist:${fromWishlistId}` : batchId ? batchForm(batchId) : 'item:new',
    // (One from the wishlist or a batch still has something to finish: saving again updates it.)
    fromWishlistId || batchId ? undefined : findSaved,
  )
  useEffect(() => {
    if (!batchId) return
    claimBatchEntry(batchId)
    return () => releaseBatchEntry(batchId)
  }, [batchId])
  const [restored, setRestored] = useState<'pending' | 'yes' | 'no'>('pending')
  const [restoredValues, setRestoredValues] = useState<ItemFormValues | null>(null)
  const latest = useRef<ItemFormValues | null>(null)
  const cacheWishlistItem = useCacheWishlistItem()
  const [loadingWishlistPhoto, setLoadingWishlistPhoto] = useState(false)

  const loadWishlistPhoto = async () => {
    if (!fromWishlist?.image_path) return
    setLoadingWishlistPhoto(true)
    try {
      await photoStep.fromBlob(await fetchPhotoBytes(await getSignedUrl(fromWishlist.image_path)))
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
    if (batchId && !draft.draft?.photo) {
      // Already added, or taken out of the list.
      setRestored('no')
      navigate('/wardrobe/batch', { replace: true })
    } else if (draft.draft?.photo) {
      photoStep.restore(draft.draft.photo)
      if (draft.draft.backPhoto) backStep.restore(draft.draft.backPhoto)
      setRestoredValues(draft.draft.values)
      setRestored('yes')
    } else setRestored('no')
  }

  const restoredId = restored === 'yes' ? draft.draft?.saveId : undefined

  // Keep the photo as soon as it's chosen, with whatever has been typed so far.
  const { save: saveDraft } = draft
  const photo = photoStep.choice
  const backPhoto = backStep.choice
  useEffect(() => {
    if (restored !== 'pending' && photo) saveDraft({ values: latest.current ?? restoredValues ?? defaults, photo, backPhoto, saveId: itemId.current ?? restoredId })
  }, [photo, backPhoto, restored, saveDraft, defaults, restoredValues, restoredId])
  const onValuesChange = useCallback(
    (values: ItemFormValues) => {
      latest.current = values
      if (photo) saveDraft({ values, photo, backPhoto, saveId: itemId.current ?? restoredId })
    },
    [saveDraft, photo, backPhoto, restoredId],
  )

  const startOver = () => {
    void draft.clear().then(draft.reopen)
    latest.current = null
    itemId.current = null
    setRestoredValues(null)
    photoStep.clear()
    backStep.clear()
    setRestored('no')
  }

  const close = async () => {
    if (batchId) {
      // It stays in the list, as it was left.
      if (photo) saveDraft({ values: latest.current ?? restoredValues ?? defaults, photo, backPhoto, saveId: itemId.current ?? restoredId })
      await draft.flush()
      navigate('/wardrobe/batch', { replace: true })
      return
    }
    if (photoStep.photo && !window.confirm('Discard this item? The photo and details will be lost.')) return
    void draft.clear()
    goBack()
  }

  const onSubmit = async (values: ItemFormValues) => {
    const front = photoStep.settle()
    const back = backStep.settle()
    if (!user || !front) return
    setProgress(0)
    const stillHere = markScreen()
    const id = (itemId.current ??= restoredId ?? crypto.randomUUID())
    if (photo) await draft.sending({ values, photo, backPhoto, saveId: id })
    try {
      const item = await createClothingItem({
        id,
        userId: user.id,
        values: toItemPayload(values),
        photo: front,
        backPhoto: back,
        onProgress: setProgress,
      })
      itemId.current = null
      cacheItem(item)
      void qc.invalidateQueries({ queryKey: clothingKeys.list() })
      void draft.clear() // saved: never wait for the phone's own storage
      if (batchId) {
        void removeBatchEntry(batchId)
        const next = nextBatchEntry(batchId)
        toast.success(`${item.name} added`, { description: next ? `${batchCount()} more to go` : undefined })
        if (stillHere()) navigate(next ? `/wardrobe/new?batch=${next.id}` : '/wardrobe', { replace: true })
        return
      }
      if (fromWishlist) {
        try {
          cacheWishlistItem(await linkConvertedItem(fromWishlist, item.id))
        } catch {
          // The piece is saved; only the wishlist link failed. Not worth blocking on.
        }
        toast.success(`${item.name} is now in your wardrobe`)
        if (stillHere()) navigate(`/wardrobe/${item.id}`, { replace: true })
        return
      }
      toast.success(`${item.name} added to your wardrobe`, {
        action: { label: 'Add another', onClick: () => navigate('/wardrobe/new') },
      })
      if (stillHere()) navigate('/wardrobe', { replace: true })
    } catch (e) {
      draft.resume()
      reportProblem('add piece: not saved', e)
      setProgress(null)
      toast.error(e instanceof Error ? e.message : "Couldn't save this item. Try again.")
    }
  }

  const saving = progress !== null
  const saveLabel = saving ? (progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : 'Saving…') : 'Save to wardrobe'

  return (
    <FocusScreen
      title="Add clothing"
      onClose={() => void close()}
      closeLabel={batchId ? 'All photos' : 'Cancel'}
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
          {!fromWishlist && (
            <Link to="/wardrobe/batch" replace className="mt-6 flex items-center justify-center gap-1.5 py-2 text-[15px] text-tint active:opacity-50">
              <Images className="size-4" aria-hidden />
              Add several at once
            </Link>
          )}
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
              {restored === 'yes' && !batchId && <DraftRestoredNotice onStartOver={startOver} />}
              <div className="grid grid-cols-2 gap-3">
                <PhotoSlot side="front" step={photoStep} onPick={photoStep.pick} />
                <PhotoSlot side="back" step={backStep} onPick={backStep.pick} onRemove={backStep.clear} />
              </div>
            </div>
          }
        />
      )}

      {categoriesLoading && photoStep.photo && <p className="mt-4 text-sm text-muted">Loading categories…</p>}

      {photoStep.cropper && <PhotoCropper {...photoStep.cropper} title="Frame the front" />}
      {!photoStep.cropper && backStep.cropper && <PhotoCropper {...backStep.cropper} title="Frame the back" />}
    </FocusScreen>
  )
}
