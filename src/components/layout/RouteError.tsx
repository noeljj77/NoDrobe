import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router'
import { CloudOff } from 'lucide-react'
import { Button, CrashScreen } from '@/components/common'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useEffect } from 'react'
import { reportProblem } from '@/services/problems/report'

/** A screen's code couldn't be downloaded (e.g. opened for the first time while offline). */
const isLoadFailure = (message?: string) => !!message && /module script|dynamically imported|Load failed|Failed to fetch/i.test(message)

export function RouteError() {
  const error = useRouteError()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  useEffect(() => {
    if (!isRouteErrorResponse(error)) reportProblem('screen', error, { screen: location.pathname.replace(/[0-9a-f-]{36}/g, ':id') })
  }, [error])
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : undefined

  if (isLoadFailure(message)) {
    return (
      <div className="pt-safe flex min-h-dvh flex-col justify-center px-6">
        <CloudOff className="mb-4 size-8 text-muted" strokeWidth={1.5} aria-hidden />
        <h1 className="font-display text-4xl leading-tight">{online ? "This screen didn't load." : "This screen isn't on this phone yet."}</h1>
        <p className="mt-3 max-w-[40ch] text-muted">
          {online ? 'Try again now that you’re connected.' : 'It opens once you’re back online. Everything you’ve already looked at still works offline.'}
        </p>
        <div className="mt-8 flex gap-3">
          {online && <Button onClick={() => window.location.reload()}>Try again</Button>}
          <Button variant={online ? 'secondary' : 'primary'} onClick={() => navigate(-1)}>
            Go back
          </Button>
        </div>
      </div>
    )
  }
  return <CrashScreen message={message} />
}
