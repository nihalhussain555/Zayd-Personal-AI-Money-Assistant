import { useState } from 'react'
import { Plus, Target } from 'lucide-react'
import { savingsApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { EmptyState } from '../components/common/EmptyState.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import { SkeletonBlock } from '../components/common/Skeleton.jsx'
import { GoalCard } from '../components/savings/GoalCard.jsx'
import { ContributionModal, GoalFormModal } from '../components/savings/GoalModals.jsx'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'

export default function SavingsPage() {
  const { user, currency, timezone, refreshKey, setToast } = useAppData()
  const [editing, setEditing] = useState(null)
  const [contributing, setContributing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const goals = useAsync(signal => savingsApi.list({ signal }), [refreshKey, user.id])
  const list = asArray(goals.data)
  const listError = goals.error ? errorText(goals.error, 'Could not load savings goals.') : ''

  const closeForms = () => { setEditing(null); setContributing(null); setFormError('') }

  const save = async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      name: form.get('name'),
      target_amount: form.get('target'),
      target_date: form.get('target_date') || null,
    }
    setBusy(true)
    setFormError('')
    try {
      if (editing?.id) await savingsApi.update(editing.id, payload)
      else await savingsApi.create(payload)
      await goals.retry()
      closeForms()
      setToast(editing?.id ? 'Savings goal updated.' : 'Savings goal created.')
    } catch (requestError) {
      setFormError(errorText(requestError, 'Could not save savings goal.'))
    } finally {
      setBusy(false)
    }
  }

  const contribute = async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setFormError('')
    try {
      await savingsApi.contribute(contributing.id, {
        amount: form.get('amount'),
        note: form.get('note') || null,
      })
      await goals.retry()
      closeForms()
      setToast('Savings contribution added.')
    } catch (requestError) {
      setFormError(errorText(requestError, 'Could not add contribution.'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async goal => {
    if (!window.confirm(`Delete the “${goal.name}” goal?`)) return
    try {
      await savingsApi.remove(goal.id)
      await goals.retry()
      setToast('Savings goal deleted.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not delete goal.'), 'error')
    }
  }

  return <div className="page-stack">
    <PageIntro
      eyebrow="MAKE ROOM FOR WHAT MATTERS"
      title="Savings goals"
      description="Turn the things you care about into steady, trackable progress."
      actions={<button className="primary-button compact-button" onClick={() => { setEditing({}); setFormError('') }}><Plus size={16}/> Create goal</button>}
    />
    {listError && !editing && !contributing && <RetryAlert message={listError} onRetry={goals.retry}/>}
    {goals.loading && !list.length
      ? <SkeletonBlock height={220}/>
      : list.length ? <div className="goal-grid">
        {list.map((goal, index) => <GoalCard
          key={goal.id}
          goal={goal}
          index={index}
          currency={currency}
          timezone={timezone}
          onContribute={value => { setContributing(value); setFormError('') }}
          onEdit={value => { setEditing(value); setFormError('') }}
          onDelete={remove}
        />)}
      </div>
      : <Panel title="Your goals">
        <EmptyState icon={Target} title="Make your first savings goal" text="Whether it’s a trip or a rainy-day fund, start with a target that feels right."/>
      </Panel>}
    {editing && <GoalFormModal
      editing={editing}
      error={formError}
      busy={busy}
      onClose={closeForms}
      onSubmit={save}
    />}
    {contributing && <ContributionModal
      goal={contributing}
      error={formError}
      busy={busy}
      onClose={closeForms}
      onSubmit={contribute}
    />}
  </div>
}
