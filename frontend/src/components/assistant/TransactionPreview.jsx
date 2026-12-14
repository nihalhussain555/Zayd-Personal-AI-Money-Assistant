import { useState } from 'react'
import { ArrowLeftRight, Receipt } from 'lucide-react'
import { amountMinor, money } from '../../utils/format.js'

export function TransactionPreview({ preview, categories, onConfirm, onCancel }) {
  const [busy, setBusy] = useState(false)
  const category = categories.find(item => item.id === preview.category_id)
  const confirmed = preview.status === 'confirmed'
  const cancelled = preview.status === 'cancelled'
  // A transfer has no category, so requiring one would leave it impossible to confirm.
  const isTransfer = preview.type === 'transfer'
  const Icon = isTransfer ? ArrowLeftRight : Receipt

  const confirm = async () => {
    setBusy(true)
    try { await onConfirm(preview) } finally { setBusy(false) }
  }
  const cancel = async () => {
    setBusy(true)
    try { await onCancel(preview) } finally { setBusy(false) }
  }

  return <div className="preview-card">
    <div className="preview-heading">
      <span><Icon size={15}/> {confirmed
        ? isTransfer ? 'Transfer saved' : 'Transaction saved'
        : cancelled ? 'Preview cancelled' : isTransfer
          ? 'Transfer preview · not saved' : 'Transaction preview · not saved'}</span>
      <strong>{money(preview.amount_minor ?? amountMinor(preview.amount))}</strong>
    </div>
    <p>{preview.description || (isTransfer ? 'Moving money' : 'New transaction')} · {isTransfer
      ? `${preview.payment_method} → ${preview.to_payment_method || '—'}, neither income nor spending`
      : category?.name || preview.category_name || 'Category needed'}</p>
    {!confirmed && !cancelled && <div className="preview-actions">
      <button className="secondary-button small-button" onClick={cancel} disabled={busy}>Cancel</button>
      <button
        className="primary-button compact-button"
        onClick={confirm}
        disabled={busy || (isTransfer ? !preview.to_payment_method : !preview.category_id)}
      >
        {busy ? 'Saving…' : 'Confirm and save'}
      </button>
    </div>}
  </div>
}
