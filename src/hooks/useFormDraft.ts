import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/app/providers/AuthProvider'
import { deleteDraft, draftKey, loadDraft, saveDraft, type Draft } from '@/services/offline/drafts'

export type FindSaved<T> = (draft: Draft<T>) => Promise<string | null | undefined>

/** Look, but never keep the form waiting long. */
async function savedName<T>(draft: Draft<T>, find: FindSaved<T>): Promise<string | null> {
  const tooLong = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000))
  return (await Promise.race([find(draft).catch(() => null), tooLong])) ?? null
}

/**
 * Keep a form's unfinished input on this device.
 *
 * - `draft` is what was restored (once `loaded`), or null;
 * - `save` stores the latest input (debounced);
 * - `sending` stores it as being saved, straight away; `resume` goes on keeping changes if that failed;
 * - `clear` forgets it (call after saving or when the user discards).
 *
 * `findSaved` (a stable function) looks up what a draft was being saved as when the app was closed or
 * reloaded, and returns its name: then it was saved after all, and isn't offered as unfinished.
 */
export function useFormDraft<T>(form: string | null, findSaved?: FindSaved<T>) {
  const { user } = useAuth()
  const key = user && form ? draftKey(user.id, form) : null
  const [state, setState] = useState<{ key: string | null; draft: Draft<T> | null }>({ key: null, draft: null })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cleared = useRef(false)
  const sent = useRef(false)
  /** Input not stored yet (waiting out the debounce). */
  const pending = useRef<{ key: string; draft: Omit<Draft<T>, 'savedAt'> } | null>(null)

  useEffect(() => {
    if (!key) return
    let active = true
    cleared.current = false
    sent.current = false
    void (async () => {
      let draft = await loadDraft<T>(key)
      const name = draft?.sent && findSaved ? await savedName(draft, findSaved) : null
      if (!active) return
      if (name) {
        draft = null
        void deleteDraft(key)
        toast.success(`${name} was saved`)
      }
      setState({ key, draft })
    })()
    return () => {
      active = false
    }
  }, [key, findSaved])

  const save = useCallback(
    (draft: Omit<Draft<T>, 'savedAt'>) => {
      if (!key || cleared.current || sent.current) return
      if (timer.current) clearTimeout(timer.current)
      pending.current = { key, draft }
      timer.current = setTimeout(() => {
        pending.current = null
        void saveDraft(key, draft)
      }, 400)
    },
    [key],
  )

  const sending = useCallback(
    async (draft: Omit<Draft<T>, 'savedAt'>) => {
      if (!key || cleared.current) return
      if (timer.current) clearTimeout(timer.current)
      pending.current = null
      sent.current = true
      // Saving never waits long for the phone's own storage.
      await Promise.race([saveDraft(key, { ...draft, sent: true }), new Promise((resolve) => setTimeout(resolve, 500))])
    },
    [key],
  )
  const resume = useCallback(() => {
    sent.current = false
  }, [])

  const reopen = useCallback(() => {
    cleared.current = false
  }, [])

  /** Store what's waiting now (leaving the form). */
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    const waiting = pending.current
    pending.current = null
    if (waiting && !cleared.current) await saveDraft(waiting.key, waiting.draft)
  }, [])

  const clear = useCallback(async () => {
    cleared.current = true
    sent.current = false
    pending.current = null
    if (timer.current) clearTimeout(timer.current)
    if (key) await deleteDraft(key)
  }, [key])

  // Closing the form mid-typing still keeps the last few keystrokes.
  useEffect(() => () => void flush(), [flush])

  return { loaded: !key || state.key === key, draft: state.key === key ? state.draft : null, save, sending, resume, reopen, clear, flush }
}

/**
 * A draft that's offered back when the form opens: `ready` once checked,
 * `restored` with its `values` if there was one. `startOver` forgets it.
 */
export function useRestorableDraft<T>(
  form: string | null,
  onRestorePhoto?: (photo: NonNullable<Draft<T>['photo']>) => void,
  onRestoreBackPhoto?: (photo: NonNullable<Draft<T>['backPhoto']>) => void,
  findSaved?: FindSaved<T>,
) {
  const draft = useFormDraft<T>(form, findSaved)
  const [state, setState] = useState<{ status: 'pending' | 'yes' | 'no'; values: T | null; saveId?: string }>({ status: 'pending', values: null })
  // Checked once, when the draft has loaded (state set during render, guarded).
  if (draft.loaded && state.status === 'pending') {
    if (draft.draft) {
      if (draft.draft.photo) onRestorePhoto?.(draft.draft.photo)
      if (draft.draft.backPhoto) onRestoreBackPhoto?.(draft.draft.backPhoto)
      setState({ status: 'yes', values: draft.draft.values, saveId: draft.draft.saveId })
    } else setState({ status: 'no', values: null })
  }
  const { save, sending, resume, reopen, clear } = draft
  return {
    ready: state.status !== 'pending',
    restored: state.status === 'yes',
    values: state.values,
    /** The id the restored draft was being saved under, if it was. */
    saveId: state.saveId,
    save,
    sending,
    resume,
    clear,
    startOver: () => {
      // What's typed from here on is kept again.
      void clear().then(reopen)
      setState({ status: 'no', values: null })
    },
  }
}
