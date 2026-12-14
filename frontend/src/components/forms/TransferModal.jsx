import { useState } from 'react'
import { ArrowLeftRight, ArrowRight } from 'lucide-react'
import { Modal } from '../common/Modal.jsx'
import { TRANSFER_METHODS } from '../../constants/index.js'
import { amountInputValue, amountMinor, localDateTimeInput, money, toDate } from '../../utils/format.js'
import { errorText } from '../../utils/errors.js'
import { asArray } from '../../utils/data.js'

/**
 * What a pocket holds just before this transfer, with a stored transfer put back so
 * editing it is measured against the money that would actually be there.
 */
function pocketFor(method, balances, transaction) {
  const rows = [...asArray(balances?.methods), ...asArray(balances?.wallets)]
  let value = Number(rows.find(item => item.payment_method === method)?.balance_minor) || 0
  if (!transaction) return value
  const stored = Number(transaction.amount_minor) || 0
  if (method === transaction.payment_method) value += stored
  if (method === transaction.to_payment_method) value -= stored
  return value
}

export function TransferModal({ transaction, timezone, currency, balances, onClose, onSave }) {
  const [form, setForm] = useState(() => ({
    amount: transaction ? amountInputValue(transaction.amount_minor) : '',
    payment_method: transaction?.payment_method || 'UPI',
    to_payment_method: transaction?.to_payment_method || 'Cash',
    description: transaction?.description || '',
    transaction_date: transaction
      ? localDateTimeInput(timezone, toDate(transaction.transaction_date) ?? new Date())
      : localDateTimeInput(timezone),
    notes: transaction?.notes || '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  // An older entry may name a pocket this form no longer offers, so keep it selectable.
  const methods = [...new Set([...TRANSFER_METHODS, form.payment_method, form.to_payment_method])]
  const from = form.payment_method
  // With no balance board there is nothing honest to check against, so the server guard decides.
  const known = Boolean(balances)
  const available = pocketFor(from, balances, transaction)
  const requested = amountMinor(form.amount.trim() || '0')
  const samePocket = form.payment_method === form.to_payment_method
  const short = known && requested > available

  const submit = async event => {
    event.preventDefault()
    if (samePocket) {
      setError('Choose two different pockets to transfer between.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSave({
        ...form,
        type: 'transfer',
        category_id: null,
        description: form.description.trim() || `${from} to ${form.to_payment_method}`,
      }, transaction?.id)
    } catch (saveError) {
      setError(errorText(saveError, 'Could not save this transfer.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={transaction ? 'Edit transfer' : 'Transfer money'} onClose={onClose}>
    <form className="stack-form" onSubmit={submit}>
      <p className="transfer-route"><ArrowLeftRight size={15}/> Moves money between your own pockets. It is never counted as income or spending.</p>
      <label>Amount<input required type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={event => update('amount', event.target.value)}/></label>
      <div className="form-two">
        <label>From<select value={form.payment_method} onChange={event => update('payment_method', event.target.value)}>
          {methods.map(method => <option key={method}>{method}</option>)}
        </select><span className="field-note">{known ? `${money(available, currency)} available` : 'Balance unavailable'}</span></label>
        <label>To<select value={form.to_payment_method} onChange={event => update('to_payment_method', event.target.value)}>
          {methods.map(method => <option key={method}>{method}</option>)}
        </select></label>
      </div>
      {samePocket
        ? <div className="inline-hint">Pick a different pocket to receive the money.</div>
        : short && <div className="error-message" role="alert">
          {from} holds {money(Math.max(available, 0), currency)}, so {money(requested, currency)} cannot be moved out of it.
        </div>}
      <label>Description <span className="optional-label">Optional</span><input maxLength={160} placeholder={`${from} to ${form.to_payment_method}`} value={form.description} onChange={event => update('description', event.target.value)}/></label>
      <label>Date and time<input required type="datetime-local" value={form.transaction_date} onChange={event => update('transaction_date', event.target.value)}/></label>
      <label>Notes <span className="optional-label">Optional</span><textarea rows="2" maxLength={1000} placeholder="Add a note" value={form.notes} onChange={event => update('notes', event.target.value)}/></label>
      {error && <div className="error-message" role="alert">{error}</div>}
      <button className="primary-button full-button" disabled={busy || samePocket || short}>{busy ? 'Saving…' : transaction ? 'Save changes' : 'Save transfer'}<ArrowRight size={16}/></button>
    </form>
  </Modal>
}
