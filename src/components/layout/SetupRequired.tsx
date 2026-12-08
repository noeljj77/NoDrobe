/**
 * Shown when the build has no Supabase settings. NoDrobe never pretends to be
 * connected: without a backend there is nothing to sign in to.
 */
export function SetupRequired({ problems }: { problems: string[] }) {
  return (
    <div className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <h1 className="font-display text-4xl leading-tight">Connect NoDrobe to Supabase</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        This copy of NoDrobe was built without its database settings, so it can't sign you in or load your wardrobe.
      </p>
      <ul className="mt-5 list-disc space-y-1 pl-5 text-[15px]">
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <p className="mt-5 text-[15px] leading-relaxed text-muted">
        Add the values to <code className="rounded bg-well px-1.5 py-0.5 text-[13px]">.env.local</code> (or the
        Vercel project's environment variables) and restart or redeploy.
      </p>
    </div>
  )
}
