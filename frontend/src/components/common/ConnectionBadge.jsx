import { CloudOff, RefreshCw, UploadCloud, Wifi } from 'lucide-react'

export function ConnectionBadge({ online, server, pending = 0, syncing = false, onRetry }) {
  if (online && server === 'ready' && !pending) return null
  const tone = !online ? 'offline' : server === 'unreachable' ? 'server' : 'sync'
  const Icon = !online ? CloudOff : pending ? UploadCloud : Wifi
  const label = !online
    ? 'Offline — drafts saved here'
    : server === 'checking'
      ? 'Connecting…'
      : server === 'unreachable'
        ? 'Server not responding'
        : syncing
          ? 'Syncing drafts…'
          : `${pending} draft${pending === 1 ? '' : 's'} to sync`

  return <div className={`status-badge ${tone}`} role="status">
    <Icon size={14}/>
    <span className="badge-text">{label}</span>
    {server === 'unreachable' && onRetry && <button onClick={onRetry}>Retry</button>}
    {pending > 0 && syncing && <RefreshCw size={13} className="spin"/>}
  </div>
}
