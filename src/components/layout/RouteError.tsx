import { isRouteErrorResponse, useRouteError } from 'react-router'
import { CrashScreen } from '@/components/common'

export function RouteError() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : undefined
  return <CrashScreen message={message} />
}
