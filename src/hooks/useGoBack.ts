import { useCallback } from 'react'
import { useNavigate } from 'react-router'

/**
 * Back to the screen you came from, exactly as you left it (scroll position, filters).
 * Opened directly, from a link or a refresh on the first screen, it goes to `fallback` instead.
 */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  return useCallback(() => {
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (index > 0) void navigate(-1)
    else void navigate(fallback, { replace: true })
  }, [navigate, fallback])
}
