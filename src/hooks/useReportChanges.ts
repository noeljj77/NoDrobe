import { useEffect, useRef } from 'react'

/** Call `onChange` with the form's values after each edit (not on first render). */
export function useReportChanges<T>(values: T, onChange?: (values: T) => void) {
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    onChange?.(values)
  }, [values, onChange])
}
