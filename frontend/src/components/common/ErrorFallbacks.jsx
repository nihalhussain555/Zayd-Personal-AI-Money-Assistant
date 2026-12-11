import { CircleHelp, RefreshCw, WalletCards, X } from 'lucide-react'
import { isChunkLoadError } from '../../utils/errors.js'

function describe(error) {
  if (isChunkLoadError(error)) return 'A part of the app did not finish loading. Reloading usually fixes it.'
  return 'This section stopped responding, so the rest of your screen is still usable.'
}

export function SectionFallback({ error, scope = 'section', variant = 'panel', onRetry }) {
  const chart = variant === 'chart'
  const detail = import.meta.env.DEV ? String(error?.message || error) : ''
  // A failed dynamic import is remembered by React, so only a real reload can recover.
  const chunk = isChunkLoadError(error)
  if (chart) {
    return <div className="chart-state chart-state-error" role="alert">
      <CircleHelp size={20}/>
      <strong>Chart unavailable</strong>
      <span>{describe(error)}</span>
      <button className="text-link" onClick={chunk ? () => window.location.reload() : onRetry}>Try again</button>
    </div>
  }
  return <div className="page-alert error-alert" role="alert">
    <span><strong>{scopeLabel(scope)} could not be displayed.</strong> {describe(error)}{detail ? ` (${detail})` : ''}</span>
    {!chunk && <button onClick={onRetry}>Try again</button>}
    <button onClick={() => window.location.reload()}><RefreshCw size={13}/> Reload</button>
  </div>
}

function scopeLabel(scope) {
  return scope === 'page' ? 'This page' : 'This section'
}

export function AppFallback({ error, onSignOut }) {
  const detail = import.meta.env.DEV ? String(error?.message || error) : ''
  return <main className="app-fallback" role="alert">
    <div className="app-fallback-card">
      <span className="app-fallback-icon"><CircleHelp size={22}/></span>
      <h1>Zayd ran into a problem</h1>
      <p>{describe(error)} Your transactions are stored on the server and are not affected.</p>
      {detail && <p className="app-fallback-detail">{detail}</p>}
      <div className="app-fallback-actions">
        <button className="primary-button compact-button" onClick={() => window.location.replace('/dashboard')}>
          <WalletCards size={16}/> Go to dashboard
        </button>
        <button className="secondary-button small-button" onClick={() => window.location.reload()}>
          <RefreshCw size={15}/> Reload app
        </button>
        {onSignOut && <button className="quiet-link" onClick={onSignOut}><X size={14}/> Sign out</button>}
      </div>
    </div>
  </main>
}
