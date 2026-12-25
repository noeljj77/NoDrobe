/**
 * Remember the screen showing now. The returned check says whether it still is: a save that
 * finishes after the owner went back must not move them off whatever they opened since.
 */
export function markScreen(): () => boolean {
  const now = () => {
    const s = window.history.state as { idx?: number; key?: string } | null
    return `${s?.idx ?? 0}:${s?.key ?? ''}`
  }
  const start = now()
  return () => now() === start
}
