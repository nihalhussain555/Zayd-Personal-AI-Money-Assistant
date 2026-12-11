import { useState } from 'react'
import { Plus, Wallet } from 'lucide-react'
import { budgetApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { EmptyState } from '../components/common/EmptyState.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import { SkeletonBlock } from '../components/common/Skeleton.jsx'
import { BudgetCard, BudgetSummary } from '../components/budgets/BudgetCard.jsx'
import { BudgetFormModal } from '../components/budgets/BudgetFormModal.jsx'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'

export default function BudgetsPage() {
  const { user, categories, currency, refreshKey, setToast } = useAppData()
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const budgets = useAsync(signal => budgetApi.list({ signal }), [refreshKey, user.id])
  const list = asArray(budgets.data)
  const listError = budgets.error ? errorText(budgets.error, 'Could not load budgets.') : ''

  const save = async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      category_id: form.get('category_id'),
      amount: form.get('amount'),
      period: form.get('period'),
    }
    setBusy(true)
    setFormError('')
    try {
      if (editing?.id) await budgetApi.update(editing.id, payload)
      else await budgetApi.create(payload)
      await budgets.retry()
      setEditing(null)
      setToast(editing?.id ? 'Budget updated.' : 'Budget created.')
    } catch (requestError) {
      setFormError(errorText(requestError, 'Could not save budget.'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async item => {
    if (!window.confirm(`Delete the ${item.period} budget for “${item.category_name || item.name}”?`)) return
    try {
      await budgetApi.remove(item.id)
      await budgets.retry()
      setToast('Budget deleted.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not delete budget.'), 'error')
    }
  }

  return <div className="page-stack">
    <PageIntro
      eyebrow="SPEND WITH INTENTION"
      title="Budgets"
      description="Set category limits and see how your actual spending compares."
      actions={<button className="primary-button compact-button" onClick={() => { setEditing({}); setFormError('') }}><Plus size={16}/> New budget</button>}
    />
    {listError && !editing && <RetryAlert message={listError} onRetry={budgets.retry}/>}
    <BudgetSummary budgets={list} currency={currency}/>
    <Panel title="Category budgets" subtitle="Progress updates from confirmed expenses">
      {budgets.loading && !list.length
        ? <SkeletonBlock height={168}/>
        : !list.length
          ? <EmptyState icon={Wallet} title="No budgets set" text="Add a category budget to give your spending a helpful boundary."/>
          : <div className="budget-list">
            {list.map(item => <BudgetCard
              key={item.id}
              item={item}
              category={categories.find(value => value.id === item.category_id)}
              currency={currency}
              onEdit={value => { setEditing(value); setFormError('') }}
              onDelete={remove}
            />)}
          </div>}
    </Panel>
    {editing && <BudgetFormModal
      editing={editing}
      categories={categories}
      error={formError}
      busy={busy}
      onClose={() => { setEditing(null); setFormError('') }}
      onSubmit={save}
    />}
  </div>
}
