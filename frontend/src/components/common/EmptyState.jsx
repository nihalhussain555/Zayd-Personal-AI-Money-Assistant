import { Receipt } from 'lucide-react'

export function EmptyState({
  icon: Icon = Receipt,
  title = 'Nothing here yet',
  text = 'Add your first transaction to see your money picture take shape.',
}) {
  return <div className="empty-state">
    <span className="empty-icon"><Icon size={21}/></span>
    <strong>{title}</strong>
    <span>{text}</span>
  </div>
}

