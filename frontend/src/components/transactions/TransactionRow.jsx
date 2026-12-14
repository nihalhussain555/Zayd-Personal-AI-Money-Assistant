import { memo } from 'react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { money, transactionDateLabel } from '../../utils/format.js'

export const TransactionRow = memo(function TransactionRow({
  item, categoryName, timezone, currency, onEdit, onDelete, onDetails,
}) {
  const isTransfer = item.type === 'transfer'
  const date = transactionDateLabel(item.transaction_date, timezone)
  const subtitle = isTransfer
    ? `${item.payment_method} → ${item.to_payment_method || '—'} · ${date}`
    : `${categoryName} · ${date} · ${item.payment_method}`
  return <article className="transaction-row">
    <span className={`transaction-mark ${item.type}`}>
      {isTransfer ? <ArrowLeftRight size={17}/>
        : item.type === 'income' ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={18}/>}
    </span>
    <button className="transaction-main" onClick={() => onDetails?.(item)}>
      <strong>{item.description}</strong>
      <span>{subtitle}</span>
    </button>
    <strong className={`transaction-amount ${item.type}`}>
      {isTransfer ? '' : item.type === 'income' ? '+' : '−'}{money(item.amount_minor, currency)}
      {isTransfer && <small>moved</small>}
    </strong>
    {(onEdit || onDelete) && <div className="row-actions">
      {onEdit && <button onClick={() => onEdit(item)} aria-label={`Edit ${item.description}`}><Pencil size={15}/></button>}
      {onDelete && <button onClick={() => onDelete(item)} aria-label={`Delete ${item.description}`}><Trash2 size={15}/></button>}
    </div>}
  </article>
})
