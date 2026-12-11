import { CloudOff, RefreshCw } from 'lucide-react'
import { clearSession } from '../../services/api.js'

// Shown when the saved session is still valid but the server could not be reached.
// Signing the user out here would throw away working credentials.
export function BootFailure({ message, onRetry }) {
  return <main className="app-fallback" role="alert">
    <div className="app-fallback-card">
      <span className="app-fallback-icon neutral"><CloudOff size={22}/></span>
      <h1>Zayd can’t reach your account</h1>
      <p>{message} Nothing you saved is affected — this normally clears as soon as the connection or the server wakes back up.</p>
      <div className="app-fallback-actions">
        <button className="primary-button compact-button" onClick={onRetry}><RefreshCw size={15}/> Try again</button>
        <button className="quiet-link" onClick={() => { clearSession(); window.location.replace('/login') }}>Sign in again</button>
      </div>
    </div>
  </main>
}
