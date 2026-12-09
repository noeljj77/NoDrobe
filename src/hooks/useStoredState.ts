import { useEffect, useState } from 'react'

/**
 * useState that survives navigation (sessionStorage) or visits (localStorage).
 * Storage failures (private mode, quota) silently fall back to memory.
 */
export function useStoredState<T>(storage: 'session' | 'local', key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = (storage === 'session' ? sessionStorage : localStorage).getItem(key)
      return raw ? ({ ...initial, ...(JSON.parse(raw) as T) } as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      ;(storage === 'session' ? sessionStorage : localStorage).setItem(key, JSON.stringify(value))
    } catch {
      /* memory only */
    }
  }, [storage, key, value])
  return [value, setValue] as const
}
