import { useState } from 'react'
import { Receipt } from 'lucide-react'
import { amountMinor, money } from '../../utils/format.js'

export function TransactionPreview({ preview, categories, onConfirm, onCancel }) {
  const [busy, setBusy] = useState(false)
  const category = categories.find(item => item.id === preview.category_id)
  const confirmed = preview.status === 'confirmed'
  const cancelled = preview.status === 'cancelled'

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
      <span><Receipt size={15}/> {confirmed ? 'Transaction saved' : cancelled ? 'Preview cancelled' : 'Transaction preview · not saved'}</span>
      <strong>{money(preview.amount_minor ?? amountMinor(preview.amount))}</strong>
    </div>
    <p>{preview.description || 'New transaction'} · {category?.name || preview.category_name || 'Category needed'}</p>
    {!confirmed && !cancelled && <div className="preview-actions">
      <button className="secondary-button small-button" onClick={cancel} disabled={busy}>Cancel</button>
      <button className="primary-button compact-button" onClick={confirm} disabled={busy || !preview.category_id}>
        {busy ? 'Saving…' : 'Confirm and save'}
      </button>
    </div>}
  </div>
}
