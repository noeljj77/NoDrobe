import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Check, CloudOff, Download, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { BottomSheet, Button, ListGroup, ListRowStatic, PageHeader } from '@/components/common'
import { useAuth } from '@/app/providers/AuthProvider'
import { useClothingItems } from '@/features/clothing/hooks'
import { applyChange } from '@/features/sync/apply'
import { describeChange, describeConflict } from '@/features/sync/describe'
import { requestSync } from '@/features/sync/engine'
import { useWishlist } from '@/features/wishlist/hooks'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { discardEntry, keepMine, retryEntry, useOutbox, type OutboxEntry } from '@/services/offline/outbox'
import { forgetQueries } from '@/services/offline/persist'
import { cacheThumbnail, clearPhotoCache, getCachedPhotoUrl, photoCacheStats } from '@/services/offline/photoCache'
import { setKeepPhotosOffline, useKeepPhotosOffline } from '@/services/offline/prefs'
import { getSignedUrl } from '@/services/storage/signedUrls'

const mb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

export function OfflineSettingsPage() {
  useDocumentTitle('Offline & sync')
  const online = useOnlineStatus()
  const outbox = useOutbox()
  const issues = outbox.filter((e) => e.status !== 'pending')
  const waiting = outbox.filter((e) => e.status === 'pending')

  return (
    <>
      <PageHeader title="Offline & sync" back="/settings" subtitle="NoDrobe keeps what you've opened on this phone, so you can look through it without a connection." />
      <div className="px-5 pb-12 md:max-w-2xl lg:px-10">
        <section className="mb-8" aria-labelledby="sync-status">
          <h2 id="sync-status" className="sr-only">Sync status</h2>
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
            {issues.length ? <AlertCircle className="size-5 text-danger" aria-hidden /> : !online ? <CloudOff className="size-5 text-muted" aria-hidden /> : waiting.length ? <RefreshCw className="size-5 text-muted" aria-hidden /> : <Check className="size-5" aria-hidden />}
            <p className="flex-1 text-[15px]">
              {issues.length
                ? `${issues.length === 1 ? '1 change needs' : `${issues.length} changes need`} your decision`
                : waiting.length
                  ? `${waiting.length === 1 ? '1 change' : `${waiting.length} changes`} waiting to sync${online ? '' : ' (offline)'}`
                  : online
                    ? 'Everything is synced'
                    : "You're offline. Nothing is waiting to sync."}
            </p>
            {online && waiting.length > 0 && (
              <Button size="sm" variant="secondary" onClick={() => requestSync()}>
                Sync now
              </Button>
            )}
          </div>
        </section>

        {issues.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-1 font-display text-[1.375rem] leading-tight">Couldn't sync</h2>
            <p className="mb-3 text-[13px] text-muted">Nothing is overwritten until you choose.</p>
            <ul className="flex flex-col gap-3">
              {issues.map((entry) => (
                <IssueCard key={entry.id} entry={entry} />
              ))}
            </ul>
          </section>
        )}

        {waiting.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-2 font-display text-[1.375rem] leading-tight">Waiting to sync</h2>
            <ul className="divide-y divide-line border-y border-line text-[15px]">
              {waiting.map((entry) => (
                <li key={entry.id} className="py-3">
                  {describeChange(entry)}
                </li>
              ))}
            </ul>
          </section>
        )}

        <ListGroup title="Works offline">
          <ListRowStatic label="Look through everything you've opened" description="Wardrobe, outfits, calendar, wishlist, laundry and statistics, as last loaded" />
          <ListRowStatic label="Quick changes, synced later" description="Laundry status, favourites, ratings, and logging what you wore" />
          <ListRowStatic label="Needs a connection" description="Adding or editing clothes, outfits, plans and wishlist items, and suggestions in Discover. Unfinished forms are kept on this phone." />
        </ListGroup>

        <StorageSettings />
      </div>
    </>
  )
}

function IssueCard({ entry }: { entry: OutboxEntry }) {
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const conflict = describeConflict(entry)
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['clothing'] })
    void qc.invalidateQueries({ queryKey: ['outfits'] })
    void qc.invalidateQueries({ queryKey: ['calendar'] })
  }
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await action()
      refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-[15px] font-medium">{describeChange(entry)}</p>
      <p className="mt-1 text-[14px] leading-relaxed text-muted">
        {conflict ? `It was changed on another device to “${conflict.theirs}” while this phone had “${conflict.mine}”.` : entry.error}
      </p>
      <div className="mt-3 flex gap-2">
        {conflict ? (
          <>
            <Button
              size="sm"
              className="flex-1"
              loading={busy}
              onClick={() =>
                void run(async () => {
                  const result = await keepMine(entry.id, applyChange)
                  if (result.status === 'done') toast.success('Kept the change from this phone')
                  else if (result.status === 'failed') toast.error(result.error)
                })
              }
            >
              Keep this phone's
            </Button>
            <Button size="sm" variant="secondary" className="flex-1" disabled={busy} onClick={() => void run(() => discardEntry(entry.id))}>
              Keep the other
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              className="flex-1"
              loading={busy}
              onClick={() =>
                void run(async () => {
                  await retryEntry(entry.id)
                  requestSync()
                })
              }
            >
              Try again
            </Button>
            <Button size="sm" variant="secondary" className="flex-1" disabled={busy} onClick={() => void run(() => discardEntry(entry.id))}>
              Discard
            </Button>
          </>
        )}
      </div>
    </li>
  )
}

function StorageSettings() {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const keep = useKeepPhotosOffline()
  const outbox = useOutbox()
  const { data: items = [] } = useClothingItems()
  const { data: wishlist = [] } = useWishlist()
  const [stats, setStats] = useState<{ count: number; bytes: number; used: number | null } | null>(null)
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.all([photoCacheStats(), navigator.storage?.estimate?.().catch(() => null)]).then(([photos, estimate]) => {
      if (active) setStats({ ...photos, used: estimate?.usage ?? null })
    })
    return () => {
      active = false
    }
  }, [version, saving])

  const saveAll = async () => {
    const paths = [...items.flatMap((i) => [i.thumbnail_path, i.back_thumbnail_path]), ...wishlist.map((w) => w.thumbnail_path)].filter((p): p is string => !!p)
    setSaving({ done: 0, total: paths.length })
    let failed = 0
    for (const [i, path] of paths.entries()) {
      try {
        if (!(await getCachedPhotoUrl(path))) await cacheThumbnail(path, await getSignedUrl(path))
      } catch {
        failed++
      }
      setSaving({ done: i + 1, total: paths.length })
    }
    setSaving(null)
    if (failed) toast.error(`${failed} ${failed === 1 ? 'photo' : 'photos'} couldn't be saved`)
    else toast.success('All thumbnails are saved on this phone')
  }

  const clear = async () => {
    if (user) await forgetQueries(user.id)
    await clearPhotoCache()
    setConfirmClear(false)
    setVersion((v) => v + 1)
    toast.success('Cleared. It fills up again as you use NoDrobe.')
  }

  return (
    <>
      <ListGroup title="On this phone">
        <ListRowStatic
          label="Space used by NoDrobe"
          description={stats ? `${stats.count} photo thumbnails (${mb(stats.bytes)})` : 'Checking…'}
          trailing={stats?.used != null ? mb(stats.used) : undefined}
        />
        <label className="flex min-h-14 cursor-pointer items-center gap-4 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">Keep photo thumbnails</span>
            <span className="mt-0.5 block text-sm text-muted">Small copies, so the wardrobe has pictures offline. Full-size photos are never kept.</span>
          </span>
          <input type="checkbox" role="switch" checked={keep} onChange={(e) => setKeepPhotosOffline(e.target.checked)} className="size-5 accent-[var(--c-ink)]" />
        </label>
      </ListGroup>

      <div className="-mt-3 mb-7 flex flex-col gap-3">
        <Button variant="secondary" fullWidth icon={<Download className="size-4" />} disabled={!online || !keep || !!saving} onClick={() => void saveAll()}>
          {saving ? `Saving thumbnails… ${saving.done} of ${saving.total}` : 'Save all thumbnails now'}
        </Button>
        <Button variant="danger" fullWidth icon={<Trash2 className="size-4" />} onClick={() => setConfirmClear(true)}>
          Clear data saved on this phone
        </Button>
      </div>

      <BottomSheet
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear data saved on this phone?"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmClear(false)}>
              Keep it
            </Button>
            <Button className="flex-1 bg-danger! text-white!" disabled={outbox.length > 0} onClick={() => void clear()}>
              Clear
            </Button>
          </div>
        }
      >
        <div className="space-y-3 px-5 pb-2 text-[15px] leading-relaxed">
          <p>Removes the copy of your wardrobe and the photo thumbnails kept for offline use. Nothing is deleted from your account.</p>
          {outbox.length > 0 && (
            <p className="rounded-xl bg-well px-4 py-3 text-[14px]">
              {outbox.length === 1 ? '1 change hasn’t' : `${outbox.length} changes haven’t`} synced yet. Sync or discard {outbox.length === 1 ? 'it' : 'them'} first.
            </p>
          )}
        </div>
      </BottomSheet>
    </>
  )
}
