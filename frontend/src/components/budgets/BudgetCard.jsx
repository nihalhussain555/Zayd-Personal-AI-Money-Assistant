import { Pencil, Trash2 } from 'lucide-react'
import { CategoryIcon } from '../common/CategoryIcon.jsx'
import { budgetState, money } from '../../utils/format.js'

export function BudgetSummary({ budgets, currency }) {
  const monthly = budgets.filter(item => item.period === 'monthly')
  const budgeted = monthly.reduce((sum, item) => sum + (Number(item.amount_minor) || 0), 0)
  const spent = monthly.reduce((sum, item) => sum + (Number(item.spent_minor) || 0), 0)
  return <div className="budget-summary-row">
    <div><span>Plan period</span><strong>Weekly and monthly</strong></div>
    <div><span>Monthly budgeted</span><strong>{money(budgeted, currency)}</strong></div>
    <div><span>Spent this month</span><strong>{money(spent, currency)}</strong></div>
  </div>
}

export function BudgetCard({ item, category, currency, onEdit, onDelete }) {
  const percent = Number(item.percent_used) || 0
  const state = budgetState(percent)
  return <article className="budget-item">
    <div className="budget-item-head">
      <span className="category-symbol" style={{ background: `${category?.color || '#36785a'}18`, color: category?.color || '#36785a' }}>
        <CategoryIcon name={category?.icon}/>
      </span>
      <div className="budget-name">
        <strong>{category?.name || item.category_name || item.name || 'All expenses'}</strong>
        <span>{item.period === 'monthly' ? 'Monthly budget' : 'Weekly budget'}</span>
      </div>
      <div className="budget-totals">
        <strong>{money(item.spent_minor, currency)} <span>/ {money(item.amount_minor, currency)}</span></strong>
        <small className={`budget-state ${state}`}>
          {percent}% used{percent >= 100 ? ' · over budget' : percent >= 90 ? ' · nearly reached' : percent >= 75 ? ' · keep an eye on it' : ''}
        </small>
      </div>
      <div className="row-actions">
        <button onClick={() => onEdit(item)} aria-label="Edit budget"><Pencil size={15}/></button>
        <button onClick={() => onDelete(item)} aria-label="Delete budget"><Trash2 size={15}/></button>
      </div>
    </div>
    <div className="progress-track"><span className={state} style={{ width: `${Math.min(percent, 100)}%` }}/></div>
  </article>
}
