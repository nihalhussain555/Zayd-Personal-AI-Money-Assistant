import { Check, CircleHelp, CloudOff, X } from 'lucide-react'

const ICONS = { success: Check, error: CircleHelp, warning: CloudOff }

export function Toast({ toast, onDismiss }) {
  if (!toast?.message) return null
  const Icon = ICONS[toast.type] || Check
  return <div className={`toast ${toast.type || 'success'}`} role={toast.type === 'error' ? 'alert' : 'status'}>
    <Icon size={16}/>
    <span>{toast.message}</span>
    <button onClick={onDismiss} aria-label="Dismiss"><X size={14}/></button>
  </div>
}
