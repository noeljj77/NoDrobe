import { useEffect, useState } from 'react'

/** A temporary blob: URL for a local file, revoked when the file changes or the component unmounts. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) return
    const next = URL.createObjectURL(blob)
    // Object URLs are an external resource: create and revoke them in the same effect (StrictMode-safe).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(next)
    return () => {
      URL.revokeObjectURL(next)
      setUrl(null)
    }
  }, [blob])
  return blob ? url : null
}
