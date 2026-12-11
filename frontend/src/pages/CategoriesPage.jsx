import { useState } from 'react'
import { ArrowRight, Plus, Pencil, ShoppingBag, Trash2 } from 'lucide-react'
import { financeApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { EmptyState } from '../components/common/EmptyState.jsx'
import { Modal } from '../components/common/Modal.jsx'
import { CategoryIcon } from '../components/common/CategoryIcon.jsx'
import { errorText } from '../utils/errors.js'

const FALLBACK_NAMES = { expense: 'Other', income: 'Other Income' }

export default function CategoriesPage() {
  const { categories, reload, setToast } = useAppData()
  const [kind, setKind] = useState('expense')
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const visible = categories.filter(item => item.type === kind)

  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const payload = { name: form.get('name'), color: form.get('color') || '#36785a' }
    try {
      if (editing?.id) await financeApi.updateCategory(editing.id, payload)
      else await financeApi.createCategory({ ...payload, type: kind, icon: 'shapes' })
      await reload()
      setEditing(null)
      setToast(editing?.id ? 'Category updated.' : 'Category created.')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not save category.'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async category => {
    const fallback = categories.find(item => item.type === category.type
      && item.name === FALLBACK_NAMES[category.type]
      && item.id !== category.id)
    const used = (Number(category.transaction_count) || 0) > 0
    if (used && !fallback) {
      setToast('This category has transactions and no reassignable fallback category.', 'error')
      return
    }
    const confirmed = used
      ? window.confirm(`Move ${category.transaction_count} transaction(s) to “${fallback.name}” and delete this category?`)
      : window.confirm(`Delete the “${category.name}” category?`)
    if (!confirmed) return
    try {
      await financeApi.deleteCategory(category.id, used ? fallback.id : null)
      await reload()
      setToast('Category deleted.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not delete category.'), 'error')
    }
  }

  return <div className="page-stack">
    <PageIntro
      eyebrow="MAKE IT YOURS"
      title="Categories"
      description="Organize expenses and income with categories that make sense to you."
      actions={<button className="primary-button compact-button" onClick={() => { setEditing({}); setError('') }}><Plus size={16}/> Add category</button>}
    />
    <Panel
      title="Your categories"
      subtitle={`${visible.length} ${kind} categories`}
      action={<div className="segmented-control compact-segment">
        <button className={kind === 'expense' ? 'selected' : ''} onClick={() => setKind('expense')}>Expenses</button>
        <button className={kind === 'income' ? 'selected' : ''} onClick={() => setKind('income')}>Income</button>
      </div>}
    >
      <div className="category-grid">
        {visible.map(category => <article className="category-card" key={category.id}>
          <span className="category-symbol" style={{ background: `${category.color}18`, color: category.color }}>
            <CategoryIcon name={category.icon}/>
          </span>
          <div className="category-card-copy">
            <strong>{category.name}</strong>
            <span>{category.transaction_count || 0} transactions {category.is_default ? '· default' : ''}</span>
          </div>
          <div className="row-actions">
            <button onClick={() => { setEditing(category); setError('') }} aria-label={`Edit ${category.name}`}><Pencil size={15}/></button>
            <button onClick={() => remove(category)} aria-label={`Delete ${category.name}`}><Trash2 size={15}/></button>
          </div>
        </article>)}
      </div>
      {!visible.length && <EmptyState icon={ShoppingBag} title={`No ${kind} categories`} text="Create a category to organize your money."/>}
    </Panel>
    {editing && <Modal title={editing.id ? 'Edit category' : 'New category'} onClose={() => { setEditing(null); setError('') }}>
      <form className="stack-form" onSubmit={submit}>
        <label>Category name<input name="name" required maxLength={50} defaultValue={editing.name || ''} placeholder="e.g. Home supplies"/></label>
        <label>Color<input name="color" type="color" defaultValue={editing.color || '#36785a'}/></label>
        {error && <div role="alert" className="error-message">{error}</div>}
        <button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Save category'}<ArrowRight size={16}/></button>
        <p className="form-note">Your categories are saved to your Zayd account.</p>
      </form>
    </Modal>}
  </div>
}
