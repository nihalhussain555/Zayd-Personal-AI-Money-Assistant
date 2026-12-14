import { useState } from 'react'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import { Modal } from '../common/Modal.jsx'
import { PAYMENT_METHODS } from '../../constants/index.js'
import { amountInputValue, amountMinor, localDateTimeInput, money, toDate } from '../../utils/format.js'
import { errorText } from '../../utils/errors.js'

export function TransactionModal({ kind, transaction, categories, timezone, currency, availableIn, onClose, onSave }) {
  const [activeKind, setActiveKind] = useState(kind)
  const [form, setForm] = useState(() => ({
    amount: transaction ? amountInputValue(transaction.amount_minor) : '',
    description: transaction?.description || '',
    category_id: transaction?.category_id || '',
    payment_method: transaction?.payment_method || 'UPI',
    transaction_date: transaction
      ? localDateTimeInput(timezone, toDate(transaction.transaction_date) ?? new Date())
      : localDateTimeInput(timezone),
    notes: transaction?.notes || '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options = categories.filter(category => category.type === activeKind)
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))

  // Spending more than a pocket holds is usually a forgotten income entry, not a reason to
  // refuse a real purchase, so this warns and lets the dashboard show the pocket as overdue.
  const requested = amountMinor(form.amount.trim() || '0')
  const stored = transaction && transaction.type === activeKind
    && transaction.payment_method === form.payment_method ? Number(transaction.amount_minor) || 0 : 0
  const held = Number(availableIn?.(form.payment_method)) + stored
  const short = activeKind === 'expense' && Number.isFinite(held) && requested > held

  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave({ ...form, type: activeKind }, transaction?.id)
    } catch (saveError) {
      setError(errorText(saveError, 'Could not save this transaction.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={`${transaction ? 'Edit' : 'Add'} ${activeKind}`} onClose={onClose}>
    <form className="stack-form" onSubmit={submit}>
      <div className="segmented-control">
        <button type="button" className={activeKind === 'expense' ? 'selected expense-selected' : ''} onClick={() => { setActiveKind('expense'); update('category_id', '') }} disabled={Boolean(transaction)}>Expense</button>
        <button type="button" className={activeKind === 'income' ? 'selected income-selected' : ''} onClick={() => { setActiveKind('income'); update('category_id', '') }} disabled={Boolean(transaction)}>Income</button>
      </div>
      <label>Amount<input required type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={event => update('amount', event.target.value)}/></label>
      <label>Description<input required maxLength={160} placeholder={activeKind === 'expense' ? 'e.g. Lunch with friends' : 'e.g. Monthly stipend'} value={form.description} onChange={event => update('description', event.target.value)}/></label>
      <div className="form-two">
        <label>Category<select required value={form.category_id} onChange={event => update('category_id', event.target.value)}>
          <option value="">Choose category</option>
          {options.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select></label>
        <label>Payment method<select value={form.payment_method} onChange={event => update('payment_method', event.target.value)}>
          {PAYMENT_METHODS.map(method => <option key={method}>{method}</option>)}
        </select></label>
      </div>
      {short && <div className="overspend-hint" role="status">
        <TriangleAlert size={15}/>
        <span>{form.payment_method} holds {money(Math.max(held, 0), currency)}. Saving this leaves it
          {' '}{money(requested - held, currency)} over — recorded anyway, and shown as overdue.</span>
      </div>}
      <label>Date and time<input required type="datetime-local" value={form.transaction_date} onChange={event => update('transaction_date', event.target.value)}/></label>
      <label>Notes <span className="optional-label">Optional</span><textarea rows="2" maxLength={1000} placeholder="Add a note" value={form.notes} onChange={event => update('notes', event.target.value)}/></label>
      {error && <div className="error-message" role="alert">{error}</div>}
      <button className="primary-button full-button" disabled={busy || options.length === 0}>{busy ? 'Saving…' : transaction ? 'Save changes' : 'Save transaction'}<ArrowRight size={16}/></button>
      {!options.length && <div className="inline-hint">Create a {activeKind} category before adding this transaction.</div>}
    </form>
  </Modal>
}
