import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Images, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/common'
import { FocusScreen } from '@/components/layout/FocusLayout'
import { useAuth } from '@/app/providers/AuthProvider'
import { BATCH_LIMIT, addBatchPhotos, loadBatch, removeBatchEntry, useBatch, type BatchEntry } from '@/features/clothing/batch'
import { CUTOUT_BACKING } from '@/services/image/cutout'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'
import { useObjectUrl } from '@/hooks/useObjectUrl'

function Tile({ to, label, state, children }: { to: string | null; label: string; state: string; children: ReactNode }) {
  const className = 'block aspect-[3/4] overflow-hidden rounded-[14px] active:opacity-70'
  const style = { backgroundColor: CUTOUT_BACKING }
  return to ? (
    <Link to={to} aria-label={label} className={className} style={style} data-testid="batch-tile" data-state={state}>
      {children}
    </Link>
  ) : (
    <div role="img" aria-label={label} className={className} style={style} data-testid="batch-tile" data-state={state}>
      {children}
    </div>
  )
}

const isPhoto = (f: File) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)

/** Pick several photos; backgrounds come off one by one while the owner adds each piece's details. */
export function BatchAddPage() {
  useDocumentTitle('Add several')
  const navigate = useNavigate()
  const goBack = useGoBack('/wardrobe')
  const { user } = useAuth()
  const entries = useBatch()
  const [loaded, setLoaded] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (user) void loadBatch(user.id).then(() => setLoaded(true))
  }, [user])

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter(isPhoto)
    e.target.value = ''
    if (!user || !files.length) return
    const room = BATCH_LIMIT - entries.length
    if (files.length > room) toast(`Up to ${BATCH_LIMIT} at a time: the first ${room} were added.`)
    const added = await addBatchPhotos(user.id, files)
    const left = Math.min(files.length, room) - added
    if (left > 0) toast.error(left === 1 ? "One photo couldn't be opened, so it was left out" : `${left} photos couldn't be opened, so they were left out`)
  }

  const ready = entries.filter((e) => e.state === 'ready').length
  const first = entries.find((e) => e.state !== 'preparing')
  const full = entries.length >= BATCH_LIMIT

  return (
    <FocusScreen
      title="Add several"
      onClose={goBack}
      closeLabel="Done"
      footer={
        first ? (
          <Button size="lg" fullWidth onClick={() => navigate(`/wardrobe/new?batch=${first.id}`)}>
            Add details
          </Button>
        ) : undefined
      }
    >
      <input ref={input} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void onPick(e)} data-testid="batch-input" />
      {!loaded ? null : entries.length === 0 ? (
        <section className="pt-4">
          <h2 className="font-display text-[2rem] leading-tight tracking-[-0.02em]">Add several at once</h2>
          <p className="mt-2 mb-8 max-w-[38ch] text-[15px] leading-relaxed text-muted">
            Choose up to {BATCH_LIMIT} photos, one piece in each. Backgrounds come off while you go through them and add each one's details.
          </p>
          <Button size="lg" fullWidth icon={<Images className="size-5" />} onClick={() => input.current?.click()}>
            Choose photos
          </Button>
        </section>
      ) : (
        <section>
          <p className="mb-4 text-[15px] text-muted" aria-live="polite">
            {entries.length === 1 ? '1 piece' : `${entries.length} pieces`} to add
            {ready < entries.length ? ` · removing backgrounds (${ready} of ${entries.length} done)` : ''}. Tap one to add its details.
          </p>
          <ul className="grid grid-cols-3 gap-2.5">
            {entries.map((entry) => (
              <BatchTile key={entry.id} entry={entry} />
            ))}
          </ul>
          {!full && (
            <Button variant="secondary" fullWidth className="mt-6" icon={<Images className="size-4" />} onClick={() => input.current?.click()}>
              Add more photos
            </Button>
          )}
        </section>
      )}
    </FocusScreen>
  )
}

function BatchTile({ entry }: { entry: BatchEntry }) {
  const url = useObjectUrl(entry.thumb)
  const busy = entry.state !== 'ready'
  const label = entry.state === 'preparing' ? 'Preparing photo' : entry.state === 'cutting' ? 'Removing background' : 'Ready'
  return (
    <li className="relative">
      <Tile
        to={entry.state === 'preparing' ? null : `/wardrobe/new?batch=${entry.id}`}
        label={`Add details for this piece (${label.toLowerCase()})`}
        state={entry.state}
      >
        {url && <img src={url} alt="" className="size-full object-cover" />}
        {busy && (
          <span className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-[11px] font-medium text-white backdrop-blur">
            <span className="size-2.5 animate-spin rounded-full border-[1.5px] border-white/40 border-t-white" aria-hidden />
            {entry.state === 'preparing' ? 'Preparing' : 'Cutting out'}
          </span>
        )}
      </Tile>
      <button
        type="button"
        onClick={() => void removeBatchEntry(entry.id)}
        aria-label="Take this photo out"
        className="absolute -top-1.5 -right-1.5 flex size-7 items-center justify-center rounded-full bg-surface text-muted shadow-sm ring-1 ring-line active:opacity-60"
      >
        <X className="size-3.5" strokeWidth={2.5} aria-hidden />
      </button>
    </li>
  )
}
