import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/app/providers/AuthProvider'
import { deleteDraft, draftKey, loadDraft, saveDraft, type Draft } from '@/services/offline/drafts'

/**
 * Keep a form's unfinished input on this device.
 *
 * - `draft` is what was restored (once `loaded`), or null;
 * - `save` stores the latest input (debounced);
 * - `clear` forgets it (call after saving or when the user discards).
 */
export function useFormDraft<T>(form: string | null) {
  const { user } = useAuth()
  const key = user && form ? draftKey(user.id, form) : null
  const [state, setState] = useState<{ key: string | null; draft: Draft<T> | null }>({ key: null, draft: null })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cleared = useRef(false)
  /** Input not stored yet (waiting out the debounce). */
  const pending = useRef<{ key: string; draft: Omit<Draft<T>, 'savedAt'> } | null>(null)

  useEffect(() => {
    if (!key) return
    let active = true
    cleared.current = false
    void loadDraft<T>(key).then((draft) => active && setState({ key, draft }))
    return () => {
      active = false
    }
  }, [key])

  const save = useCallback(
    (draft: Omit<Draft<T>, 'savedAt'>) => {
      if (!key || cleared.current) return
      if (timer.current) clearTimeout(timer.current)
      pending.current = { key, draft }
      timer.current = setTimeout(() => {
        pending.current = null
        void saveDraft(key, draft)
      }, 400)
    },
    [key],
  )

  /** Store what's waiting now (leaving the form). */
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    const waiting = pending.current
    pending.current = null
    if (waiting && !cleared.current) await saveDraft(waiting.key, waiting.draft)
  }, [])

  const clear = useCallback(async () => {
    cleared.current = true
    pending.current = null
    if (timer.current) clearTimeout(timer.current)
    if (key) await deleteDraft(key)
  }, [key])

  // Closing the form mid-typing still keeps the last few keystrokes.
  useEffect(() => () => void flush(), [flush])

  return { loaded: !key || state.key === key, draft: state.key === key ? state.draft : null, save, clear, flush }
}

/**
 * A draft that's offered back when the form opens: `ready` once checked,
 * `restored` with its `values` if there was one. `startOver` forgets it.
 */
export function useRestorableDraft<T>(
  form: string | null,
  onRestorePhoto?: (photo: NonNullable<Draft<T>['photo']>) => void,
  onRestoreBackPhoto?: (photo: NonNullable<Draft<T>['backPhoto']>) => void,
) {
  const draft = useFormDraft<T>(form)
  const [state, setState] = useState<{ status: 'pending' | 'yes' | 'no'; values: T | null }>({ status: 'pending', values: null })
  // Checked once, when the draft has loaded (state set during render, guarded).
  if (draft.loaded && state.status === 'pending') {
    if (draft.draft) {
      if (draft.draft.photo) onRestorePhoto?.(draft.draft.photo)
      if (draft.draft.backPhoto) onRestoreBackPhoto?.(draft.draft.backPhoto)
      setState({ status: 'yes', values: draft.draft.values })
    } else setState({ status: 'no', values: null })
  }
  const { save, clear } = draft
  return {
    ready: state.status !== 'pending',
    restored: state.status === 'yes',
    values: state.values,
    save,
    clear,
    startOver: () => {
      void clear()
      setState({ status: 'no', values: null })
    },
  }
}
