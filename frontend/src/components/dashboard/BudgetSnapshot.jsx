import { Link } from 'react-router-dom'
import { ArrowRight, ChevronLeft, ChevronRight, Plus, Target } from 'lucide-react'
import { budgetState, money, progressPercent } from '../../utils/format.js'

export function MonthPicker({ month, onShift, onAdd }) {
  return <>
    <div className="month-picker">
      <button onClick={() => onShift(-1)} aria-label="Previous month"><ChevronLeft size={16}/></button>
      <span>{month}</span>
      <button onClick={() => onShift(1)} aria-label="Next month"><ChevronRight size={16}/></button>
    </div>
    <button className="primary-button compact-button" onClick={onAdd}><Plus size={15}/> Add</button>
  </>
}

export function BudgetSnapshot({ budget, currency }) {
  const total = Number(budget?.amount_minor) || 0
  const spent = Number(budget?.spent_minor) || 0
  if (!total) {
    return <div className="budget-empty">
      <div className="budget-ring"><Target size={23}/></div>
      <strong>Give your month a plan</strong>
      <p>Set category limits and keep an eye on how you’re tracking.</p>
      <Link className="secondary-button" to="/budgets">Create a budget</Link>
    </div>
  }
  const percent = progressPercent(spent, total)
  return <div className="dashboard-budget">
    <div className="dashboard-budget-totals">
      <span>Spent <strong>{money(spent, currency)}</strong></span>
      <span>Budget <strong>{money(total, currency)}</strong></span>
    </div>
    <div className="progress-track">
      <span className={budgetState(percent)} style={{ width: `${Math.min(percent, 100)}%` }}/>
    </div>
    <p>{percent}% of your monthly category budgets used.</p>
    <Link className="secondary-button" to="/budgets">View budgets</Link>
  </div>
}
