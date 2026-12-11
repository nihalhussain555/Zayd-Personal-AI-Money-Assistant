import { Flag, Pencil, Plus, Trash2 } from 'lucide-react'
import { money, progressPercent, shortDateLabel } from '../../utils/format.js'

export function GoalCard({ goal, index, currency, timezone, onContribute, onEdit, onDelete }) {
  const progress = Math.min(100, progressPercent(goal.saved_minor, goal.target_minor))
  const remaining = Math.max(0, (Number(goal.target_minor) || 0) - (Number(goal.saved_minor) || 0))
  return <article className="goal-card">
    <div className={`goal-art goal-art-${index % 3}`}>
      <span><Flag size={19}/></span>
      <div><small>SAVING TOWARD</small><strong>{goal.name}</strong></div>
    </div>
    <div className="goal-values">
      <div><span>Saved so far</span><strong>{money(goal.saved_minor, currency)}</strong></div>
      <div><span>Target</span><strong>{money(goal.target_minor, currency)}</strong></div>
    </div>
    <div className="progress-track"><span style={{ width: `${progress}%` }}/></div>
    <div className="goal-progress">
      <strong>{progress}%</strong>
      <span>{remaining ? `${money(remaining, currency)} to go` : 'Goal reached'}</span>
    </div>
    <div className="goal-footer">
      <span>{goal.target_date ? `Target ${shortDateLabel(goal.target_date, timezone)}` : 'No target date'}</span>
      <div className="row-actions">
        <button onClick={() => onContribute(goal)} aria-label={`Add contribution to ${goal.name}`} title="Add contribution"><Plus size={15}/></button>
        <button onClick={() => onEdit(goal)} aria-label={`Edit ${goal.name}`}><Pencil size={15}/></button>
        <button onClick={() => onDelete(goal)} aria-label={`Delete ${goal.name}`}><Trash2 size={15}/></button>
      </div>
    </div>
  </article>
}
