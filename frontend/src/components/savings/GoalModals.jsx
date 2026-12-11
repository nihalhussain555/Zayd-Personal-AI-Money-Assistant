import { Modal } from '../common/Modal.jsx'
import { amountInputValue } from '../../utils/format.js'

export function GoalFormModal({ editing, error, busy, onClose, onSubmit }) {
  return <Modal title={editing.id ? 'Edit savings goal' : 'Create a savings goal'} onClose={onClose}>
    <form className="stack-form" onSubmit={onSubmit}>
      <label>Goal name<input name="name" required maxLength={80} defaultValue={editing.name || ''} placeholder="e.g. Weekend getaway"/></label>
      <label>Target amount (₹)<input name="target" type="number" step="0.01" min="0.01" required defaultValue={editing.target_minor ? amountInputValue(editing.target_minor) : ''}/></label>
      <label>Target date <span className="optional-label">Optional</span><input name="target_date" type="date" defaultValue={editing.target_date || ''}/></label>
      {error && <div className="error-message" role="alert">{error}</div>}
      <div className="inline-hint">Record saved amounts as explicit contributions; contributions do not alter your calculated account balance.</div>
      <button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Save goal'}</button>
    </form>
  </Modal>
}

export function ContributionModal({ goal, error, busy, onClose, onSubmit }) {
  return <Modal title={`Add to ${goal.name}`} onClose={onClose}>
    <form className="stack-form" onSubmit={onSubmit}>
      <label>Contribution amount (₹)<input name="amount" type="number" step="0.01" min="0.01" required autoFocus/></label>
      <label>Note <span className="optional-label">Optional</span><input name="note" maxLength={300} placeholder="e.g. Monthly savings"/></label>
      {error && <div className="error-message" role="alert">{error}</div>}
      <button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Add contribution'}</button>
    </form>
  </Modal>
}
