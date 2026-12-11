import { RefreshCw } from 'lucide-react'

export function RetryAlert({ message, onRetry, actionLabel = 'Try again', children }) {
  return <div className="page-alert error-alert" role="alert">
    <span>{message}</span>
    {children}
    {onRetry && <button onClick={onRetry}><RefreshCw size={13}/> {actionLabel}</button>}
  </div>
}
