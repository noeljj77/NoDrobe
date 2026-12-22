import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { AlertCircle, Archive, FileSpreadsheet, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { BottomSheet, Button, PageHeader, Switch } from '@/components/common'
import { useAuth } from '@/app/providers/AuthProvider'
import { exportBackup, exportSpreadsheets, saveFile, type ExportResult } from '@/features/backup/export'
import { BackupFileError, prepareImport, readBackupFile, runImport, type LoadedBackup } from '@/features/backup/import'
import { summarisePlan, type Changes, type ImportPlan } from '@/features/backup/plan'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useLastBackup, useNoteBackup } from '@/features/backup/reminder'
import { relativeTime } from '@/utils/relativeTime'

type Progress = { step: string; done?: number; total?: number } | null

const progressText = (p: NonNullable<Progress>) => (p.total ? `${p.step}… ${p.done} of ${p.total}` : `${p.step}…`)

export function DataSettingsPage() {
  useDocumentTitle('Export & backup')
  const online = useOnlineStatus()

  return (
    <>
      <PageHeader title="Export & backup" back="/settings" subtitle="Your wardrobe is stored in your NoDrobe account. A backup is a copy you keep yourself." />
      <div className="space-y-10 px-5 pb-12 md:max-w-2xl lg:px-10">
        {!online && (
          <p className="flex items-center gap-2 rounded-2xl bg-well px-4 py-3 text-[14px]">
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            Backups and restores need a connection.
          </p>
        )}
        <BackupSection online={online} />
        <SpreadsheetSection online={online} />
        <RestoreSection online={online} />
        <section aria-labelledby="keep-safe">
          <h2 id="keep-safe" className="mb-2 font-display text-[1.375rem] leading-tight">Keeping it safe</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-muted">
            <li>Make a backup with photos every month or two, and after adding a lot of clothes.</li>
            <li>Save it somewhere other than this phone: iCloud Drive, Google Drive or a computer.</li>
            <li>Keep the last two or three, in case one is ever damaged.</li>
          </ul>
        </section>
      </div>
    </>
  )
}

function useExport(run: (onProgress: (step: string, done?: number, total?: number) => void) => Promise<ExportResult>, onSaved?: () => Promise<void>) {
  const [progress, setProgress] = useState<Progress>(null)
  const start = async () => {
    setProgress({ step: 'Starting' })
    try {
      const result = await run((step, done, total) => setProgress({ step, done, total }))
      setProgress({ step: 'Saving' })
      if (!(await saveFile(result.file))) {
        toast('Not saved', { description: 'You closed it before choosing where to save.' })
        return
      }
      // Only a complete one counts as the last backup.
      if (!result.missingPhotos) await onSaved?.()
      if (result.missingPhotos) toast.warning(`Backup saved, but ${result.missingPhotos} ${result.missingPhotos === 1 ? 'photo' : 'photos'} couldn't be included`, { description: 'Try again on a better connection for a complete one.' })
      else toast.success(`Saved ${result.file.name}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the export")
    } finally {
      setProgress(null)
    }
  }
  return { progress, start }
}

function BackupSection({ online }: { online: boolean }) {
  const { user } = useAuth()
  const [photos, setPhotos] = useState(true)
  const { data: lastBackup } = useLastBackup()
  const { progress, start } = useExport((onProgress) => exportBackup(user!.id, photos, onProgress), useNoteBackup())
  return (
    <section aria-labelledby="backup">
      <h2 id="backup" className="mb-1 font-display text-[1.375rem] leading-tight">Back up everything</h2>
      <p className="mb-4 text-[14px] leading-relaxed text-muted">
        Clothes, outfits, calendar plans, wear history, wishlist and settings, in one file you can restore later.
        {lastBackup ? ` Last backup: ${relativeTime(lastBackup)}.` : ''}
      </p>
      <label className="mb-4 flex cursor-pointer items-center gap-4 rounded-2xl bg-field px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px]">Include photos</span>
          <span className="mt-0.5 block text-sm text-muted">A complete copy as a .zip. Without them, it's a small .json file.</span>
        </span>
        <Switch checked={photos} onChange={(e) => setPhotos(e.target.checked)} />
      </label>
      <Button fullWidth size="lg" icon={<Archive className="size-4" />} loading={!!progress} disabled={!online} onClick={() => void start()}>
        {progress ? progressText(progress) : 'Create backup'}
      </Button>
    </section>
  )
}

function SpreadsheetSection({ online }: { online: boolean }) {
  const { progress, start } = useExport(exportSpreadsheets)
  return (
    <section aria-labelledby="spreadsheets">
      <h2 id="spreadsheets" className="mb-1 font-display text-[1.375rem] leading-tight">Spreadsheets</h2>
      <p className="mb-4 text-[14px] leading-relaxed text-muted">CSV files of your clothing, outfits, wishlist, calendar plans and wear history, for Numbers, Excel or Google Sheets. For reading, not restoring.</p>
      <Button variant="secondary" fullWidth icon={<FileSpreadsheet className="size-4" />} loading={!!progress} disabled={!online} onClick={() => void start()}>
        {progress ? progressText(progress) : 'Export as spreadsheets'}
      </Button>
    </section>
  )
}

function RestoreSection({ online }: { online: boolean }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [preview, setPreview] = useState<{ loaded: LoadedBackup; plan: ImportPlan } | null>(null)
  const [problem, setProblem] = useState<{ message: string; details: string[] } | null>(null)

  const choose = async (file: File | undefined) => {
    if (!file || !user) return
    setReading(true)
    setProblem(null)
    try {
      const loaded = await readBackupFile(file)
      setPreview({ loaded, plan: await prepareImport(loaded, user.id) })
    } catch (e) {
      if (e instanceof BackupFileError) setProblem({ message: e.message, details: e.details })
      else toast.error(e instanceof Error ? e.message : "Couldn't read this backup")
    } finally {
      setReading(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <section aria-labelledby="restore">
      <h2 id="restore" className="mb-1 font-display text-[1.375rem] leading-tight">Restore a backup</h2>
      <p className="mb-4 text-[14px] leading-relaxed text-muted">Adds what's missing from a NoDrobe backup. You'll see what it contains first, and nothing here is changed unless you choose to.</p>
      <input ref={input} type="file" accept=".zip,.json,application/zip,application/json" className="sr-only" aria-label="Choose a backup file" onChange={(e) => void choose(e.target.files?.[0])} />
      <Button variant="secondary" fullWidth icon={<Upload className="size-4" />} loading={reading} disabled={!online} onClick={() => input.current?.click()}>
        {reading ? 'Reading the backup…' : 'Choose a backup file'}
      </Button>
      {problem && (
        <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-surface px-4 py-3 text-[14px] leading-relaxed">
          <p className="font-medium">{problem.message}</p>
          {problem.details.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-muted">
              {problem.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {preview && (
        <ImportPreview
          {...preview}
          onClose={() => setPreview(null)}
          onDone={() => {
            setPreview(null)
            void qc.invalidateQueries()
          }}
        />
      )}
    </section>
  )
}

const SECTIONS: { key: keyof Pick<ImportPlan, 'items' | 'outfits' | 'plans' | 'wear' | 'wishlist' | 'settings'>; label: string }[] = [
  { key: 'items', label: 'Clothes' },
  { key: 'outfits', label: 'Outfits' },
  { key: 'plans', label: 'Calendar plans' },
  { key: 'wear', label: 'Wear history' },
  { key: 'wishlist', label: 'Wishlist' },
  { key: 'settings', label: 'Settings' },
]

function ImportPreview({ loaded, plan, onClose, onDone }: { loaded: LoadedBackup; plan: ImportPlan; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth()
  const [replace, setReplace] = useState(false)
  const [addPhotos, setAddPhotos] = useState(true)
  const [progress, setProgress] = useState<Progress>(null)
  const totals = summarisePlan(plan)
  const { backup } = loaded
  const nothing = totals.add === 0 && (!addPhotos || totals.photos === 0) && (!replace || totals.differ === 0)
  const noPhotos = !backup.includesPhotos && !plan.sameAccount && plan.items.add.some((i) => i.image_path)

  const start = async () => {
    if (!user) return
    setProgress({ step: 'Starting' })
    try {
      const result = await runImport(plan, loaded, user.id, { replace, addPhotos }, (step, done, total) => setProgress({ step, done, total }))
      const parts = [result.added && `${result.added} added`, result.replaced && `${result.replaced} replaced`, !result.added && result.photos && `photos for ${result.photos} ${result.photos === 1 ? 'piece' : 'pieces'}`].filter(Boolean)
      toast.success(parts.length ? `Backup restored: ${parts.join(', ')}` : 'Backup restored', {
        description: result.photosMissing ? `${result.photosMissing} ${result.photosMissing === 1 ? 'photo' : 'photos'} couldn't be restored. Restore the same file again to add ${result.photosMissing === 1 ? 'it' : 'them'}.` : undefined,
      })
      onDone()
    } catch (e) {
      setProgress(null)
      toast.error(e instanceof Error ? e.message : "Couldn't finish restoring", { description: 'Anything already added was kept. Restoring the same file again adds the rest.' })
    }
  }

  return (
    <BottomSheet
      open
      onClose={() => !progress && onClose()}
      title="Restore this backup?"
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" disabled={!!progress} onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" loading={!!progress} disabled={nothing} onClick={() => void start()}>
            {progress ? progressText(progress) : nothing ? 'Nothing to add' : replace && totals.differ ? 'Restore and replace' : 'Restore'}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 pb-2 text-[15px] leading-relaxed">
        <p className="text-muted">
          Made on {format(parseISO(backup.exportedAt), 'd MMM yyyy')}
          {backup.includesPhotos ? ', with photos' : ', without photos'}.
          {!plan.sameAccount && ' It comes from a different account, so everything in it is added as your own.'}
        </p>

        <table className="w-full text-[14px]">
          <caption className="sr-only">What the backup contains, compared with your wardrobe now</caption>
          <thead>
            <tr className="text-left text-[13px] text-muted">
              <th scope="col" className="pb-2 font-normal">In the backup</th>
              <th scope="col" className="pb-2 text-right font-normal">New</th>
              <th scope="col" className="pb-2 text-right font-normal">Already here</th>
              <th scope="col" className="pb-2 text-right font-normal">Different</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-y border-line">
            {SECTIONS.map(({ key, label }) => {
              const c = plan[key] as Changes<unknown>
              return (
                <tr key={key}>
                  <th scope="row" className="py-2 text-left font-normal">{label}</th>
                  <td className="py-2 text-right tabular-nums">{c.add.length}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{c.same}</td>
                  <td className="py-2 text-right tabular-nums">{c.differ.length}</td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {plan.categories.length > 0 && <p className="text-[14px]">Also adds your own clothing {plan.categories.length === 1 ? 'type' : 'types'}: {plan.categories.map((c) => c.name).join(', ')}.</p>}

        {noPhotos && <p className="rounded-xl bg-well px-4 py-3 text-[14px]">This backup has no photos, so restored clothes won't have pictures.</p>}

        {plan.notes.length > 0 && (
          <div className="text-[14px]">
            <p>Left out:</p>
            <ul className="list-disc pl-5 text-muted">
              {plan.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}

        {totals.photos > 0 && (
          <label className="flex cursor-pointer items-center gap-4 rounded-2xl bg-field px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px]">Add missing photos</span>
              <span className="mt-0.5 block text-[13px] text-muted">
                {totals.photos === 1 ? '1 piece here has no photo' : `${totals.photos} pieces here have no photo`}, but the backup does.
              </span>
            </span>
            <Switch checked={addPhotos} onChange={(e) => setAddPhotos(e.target.checked)} />
          </label>
        )}

        {totals.differ > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-[14px]">
              {totals.differ === 1 ? '1 record has' : `${totals.differ} records have`} changed since this backup was made. Which version should NoDrobe keep?
            </legend>
            <label className="flex cursor-pointer items-start gap-3 rounded-[14px] bg-field px-4 py-3 has-checked:shadow-[0_0_0_2px_var(--c-ink)]">
              <input type="radio" name="conflicts" checked={!replace} onChange={() => setReplace(false)} className="mt-1 accent-[var(--c-ink)]" />
              <span>
                <span className="block">Keep what's in NoDrobe now</span>
                <span className="block text-[13px] text-muted">Only add what's missing.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-[14px] bg-field px-4 py-3 has-checked:shadow-[0_0_0_2px_var(--c-ink)]">
              <input type="radio" name="conflicts" checked={replace} onChange={() => setReplace(true)} className="mt-1 accent-[var(--c-ink)]" />
              <span>
                <span className="block">Use the backup's version</span>
                <span className="block text-[13px] text-muted">Replaces {totals.differ === 1 ? 'it' : `all ${totals.differ}`} with the backup's details. This can't be undone.</span>
              </span>
            </label>
          </fieldset>
        )}

        <p className="text-[13px] text-muted">Nothing is deleted. Clothes, outfits and plans you've added since stay as they are.</p>
      </div>
    </BottomSheet>
  )
}
