import { Pencil, Trash2 } from 'lucide-react'
import { Modal } from '../common/Modal.jsx'
import { money, timeLabel, transactionDateLabel } from '../../utils/format.js'

const TYPE_LABELS = { expense: 'Expense', income: 'Income', transfer: 'Transfer' }

export function TransactionDetailsModal({ item, categories, timezone, currency, onClose, onEdit, onDelete }) {
  const category = categories.find(value => value.id === item.category_id)
  const isTransfer = item.type === 'transfer'
  return <Modal title="Transaction details" onClose={onClose}>
    <div className="transaction-detail">
      <div className={`detail-amount ${item.type}`}>
        {isTransfer ? '' : item.type === 'income' ? '+' : '−'}{money(item.amount_minor, currency)}
      </div>
      <h3>{item.description}</h3>
      <span className={`status-pill ${item.status}`}>{item.status}</span>
      <div className="detail-list">
        <div><span>Type</span><strong>{TYPE_LABELS[item.type] || item.type}</strong></div>
        {isTransfer
          ? <div><span>Moved</span><strong>{item.payment_method} → {item.to_payment_method || '—'}</strong></div>
          : <>
            <div><span>Category</span><strong>{category?.name || 'Category removed'}</strong></div>
            <div><span>Payment method</span><strong>{item.payment_method}</strong></div>
          </>}
        <div><span>Date</span><strong>{transactionDateLabel(item.transaction_date, timezone)} · {timeLabel(item.transaction_date, timezone)}</strong></div>
        {item.notes && <div><span>Notes</span><strong>{item.notes}</strong></div>}
      </div>
      <div className="detail-actions">
        <button className="secondary-button small-button" onClick={() => onEdit(item)}><Pencil size={14}/> Edit</button>
        <button className="danger-button" onClick={() => onDelete(item)}><Trash2 size={14}/> Delete</button>
      </div>
    </div>
  </Modal>
}
