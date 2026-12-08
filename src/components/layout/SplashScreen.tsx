/** Shown while the saved session is being restored. Matches the manifest background. */
export function SplashScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Loading NoDrobe">
      <span className="animate-shimmer font-display text-3xl tracking-[-0.01em]">NoDrobe</span>
    </div>
  )
}
