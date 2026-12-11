import { Modal } from '../common/Modal.jsx'
import { amountInputValue } from '../../utils/format.js'

export function BudgetFormModal({ editing, categories, error, busy, onClose, onSubmit }) {
  return <Modal title={editing.id ? 'Edit budget' : 'Create a budget'} onClose={onClose}>
    <form className="stack-form" onSubmit={onSubmit}>
      <label>Expense category
        <select name="category_id" required defaultValue={editing.category_id || ''}>
          <option value="">Choose category</option>
          {categories.filter(item => item.type === 'expense').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <div className="form-two">
        <label>Budget period
          <select name="period" defaultValue={editing.period || 'monthly'}>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
        <label>Budget limit (₹)
          <input name="amount" type="number" min="0.01" step="0.01" required
            defaultValue={editing.amount_minor ? amountInputValue(editing.amount_minor) : ''} placeholder="e.g. 5000"/>
        </label>
      </div>
      {error && <div className="error-message" role="alert">{error}</div>}
      <div className="inline-hint">Progress is calculated from confirmed expenses in your account.</div>
      <button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Save budget'}</button>
    </form>
  </Modal>
}
