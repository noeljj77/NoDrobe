import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './Button'
import { reportProblem } from '@/services/problems/report'

interface Props {
  children: ReactNode
}
interface State {
  error: Error | null
}

/** Last-resort boundary around the whole app. Route-level errors use RouteError. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Log only the message and component stack — never user data.
    console.error('NoDrobe crashed:', error.message, info.componentStack)
    reportProblem('crash', error, { screen: location.pathname.replace(/[0-9a-f-]{36}/g, ':id'), components: info.componentStack?.slice(0, 800) })
  }

  render() {
    if (!this.state.error) return this.props.children
    return <CrashScreen message={this.state.error.message} />
  }
}

export function CrashScreen({ message }: { message?: string }) {
  return (
    <div className="pt-safe flex min-h-dvh flex-col justify-center px-6">
      <h1 className="font-display text-4xl leading-tight">Something broke on this screen.</h1>
      <p className="mt-3 max-w-[40ch] text-muted">
        Your wardrobe data is safe. Reload NoDrobe to try again. If it keeps happening, note what you tapped last.
      </p>
      {message && <p className="mt-4 rounded-xl bg-well px-4 py-3 font-mono text-xs break-words text-muted">{message}</p>}
      <div className="mt-8 flex gap-3">
        <Button onClick={() => window.location.reload()}>Reload NoDrobe</Button>
        <Button variant="secondary" onClick={() => window.location.assign('/')}>
          Go to Home
        </Button>
      </div>
    </div>
  )
}
