import { memo } from 'react'
import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { money, transactionDateLabel } from '../../utils/format.js'

export const TransactionRow = memo(function TransactionRow({
  item, categoryName, timezone, currency, onEdit, onDelete, onDetails,
}) {
  return <article className="transaction-row">
    <span className={`transaction-mark ${item.type}`}>
      {item.type === 'income' ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={18}/>}
    </span>
    <button className="transaction-main" onClick={() => onDetails?.(item)}>
      <strong>{item.description}</strong>
      <span>{categoryName} · {transactionDateLabel(item.transaction_date, timezone)} · {item.payment_method}</span>
    </button>
    <strong className={`transaction-amount ${item.type}`}>
      {item.type === 'income' ? '+' : '−'}{money(item.amount_minor, currency)}
    </strong>
    {(onEdit || onDelete) && <div className="row-actions">
      {onEdit && <button onClick={() => onEdit(item)} aria-label={`Edit ${item.description}`}><Pencil size={15}/></button>}
      {onDelete && <button onClick={() => onDelete(item)} aria-label={`Delete ${item.description}`}><Trash2 size={15}/></button>}
    </div>}
  </article>
})
