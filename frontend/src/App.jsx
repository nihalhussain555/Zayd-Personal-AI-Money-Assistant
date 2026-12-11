import { Component, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, BarChart3, Bell,
  CalendarDays, Check, ChevronLeft, ChevronRight, CircleHelp, Clock3,
  Download, Eye, EyeOff, FileText, Filter, Flag, Gift, Home,
  LayoutDashboard, LogOut, Mail, Menu, MessageCircle, Moon, MoreHorizontal, Pencil,
  Plus, Receipt, Search, Send, Settings, Shield, ShoppingBag, Sparkles, Sun,
  Target, Trash2, TrendingDown, TrendingUp, Wallet, WalletCards, X,
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line,
  LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  analyticsApi, assistantApi, authApi, budgetApi, clearSession, dashboardApi,
  financeApi, hasSession, savingsApi, wakeApi,
} from './services/api.js'
import './dashboard.css'

const PAGE_META = {
  '/dashboard': ['Overview', LayoutDashboard],
  '/activity': ['Daily activity', Activity],
  '/transactions': ['Transactions', Receipt],
  '/assistant': ['Zayd AI', Sparkles],
  '/categories': ['Categories', ShoppingBag],
  '/budgets': ['Budgets', Wallet],
  '/analytics': ['Analytics & reports', BarChart3],
  '/savings': ['Savings goals', Target],
  '/settings': ['Settings', Settings],
}
const PAYMENT_METHODS = ['Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer']
const CHART_COLORS = ['#36785a', '#8eb8a0', '#d2a56d', '#88a6bf', '#b69bca', '#d68270']

function dateKey(date, timezone = 'Asia/Kolkata') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date instanceof Date ? date : new Date(date))
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function localDateTimeInput(timezone = 'Asia/Kolkata', date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

function amountInputValue(amountMinor) {
  return (Number(amountMinor || 0) / 100).toFixed(2)
}

function money(amountMinor, currency = 'INR') {
  const value = Number(amountMinor || 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency, maximumFractionDigits: 2,
  }).format(value / 100)
}

function amountMinor(value) {
  return Math.round(Number(value || 0) * 100)
}

function errorText(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.code === 'ZAYD_NO_API_URL') return 'The app is not connected to a server yet (VITE_API_BASE_URL is missing).'
  if (error?.code === 'ECONNABORTED') return 'The server is taking too long to respond. It may be waking up — try again in a moment.'
  if (error && !error.response) return 'Could not reach the Zayd server. Please try again in a few seconds.'
  if (error.response.status === 429) return 'Too many attempts. Please wait a minute and try again.'
  const detail = error.response.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map(item => item.msg).filter(Boolean).join(', ') || fallback
  if (error.response.status >= 500) return 'The server ran into a problem. Please try again shortly.'
  return fallback
}

function transactionDateLabel(date, timezone) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone, day: 'numeric', month: 'short', year: 'numeric',
  }).format(new Date(date))
}

async function fetchAllTransactions(params = {}) {
  const pageSize = 100
  const first = await financeApi.transactions({ ...params, page: 1, page_size: pageSize })
  const all = [...first.items]
  for (let page = 2; all.length < first.total; page += 1) {
    const result = await financeApi.transactions({ ...params, page, page_size: pageSize })
    all.push(...result.items)
  }
  return all
}

function AuthPage({ mode, onAuthenticated }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  useEffect(() => { wakeApi() }, [])

  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const user = mode === 'register'
        ? await authApi.register({ name, email, password, timezone: 'Asia/Kolkata' })
        : await authApi.login({ email, password })
      onAuthenticated(user)
      navigate('/dashboard')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not connect. Check that the Zayd API is running.'))
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-shell">
    <section className="auth-panel">
      <Link className="brand" to="/"><span className="brand-mark"><WalletCards size={21}/></span><span>Zayd<span className="brand-dot">.</span></span></Link>
      <div className="auth-copy">
        <span className="eyebrow"><Sparkles size={14}/> YOUR MONEY, YOUR DECISIONS</span>
        <h1>{mode === 'login' ? 'Good to see you again.' : 'A clearer view starts here.'}</h1>
        <p>{mode === 'login' ? 'Sign in and pick up where you left off.' : 'Create your personal space to track spending, income and savings.'}</p>
      </div>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <label>Your name<input autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Aanya Sharma" required minLength={2}/></label>}
        <label>Email address<span className="input-wrap"><Mail size={17}/><input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required/></span></label>
        <label>Password<span className="input-wrap"><Shield size={17}/><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" required minLength={mode === 'register' ? 8 : 1}/><button className="icon-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
        {error && <div role="alert" className="error-message">{error}</div>}
        <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}<ArrowRight size={17}/></button>
      </form>
      <p className="auth-switch">{mode === 'login' ? 'New to Zayd?' : 'Already have an account?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create an account' : 'Sign in'}</Link></p>
      <p className="privacy-note">Your financial information stays private and belongs to you.</p>
    </section>
    <aside className="auth-aside"><div className="aside-orb orb-one"/><div className="aside-orb orb-two"/><div className="aside-content"><div className="quote-icon">“</div><blockquote>Small steps today make a more confident tomorrow.</blockquote><p>Build a money habit that works for you.</p><div className="aside-caption"><span/> A calmer way to manage money</div></div><div className="aside-footer">PERSONAL FINANCE, MADE HUMAN</div></aside>
  </main>
}

function AppShell({ user, onUserUpdated, onLogout }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])
  const [dailySummary, setDailySummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState(null)
  const [modal, setModal] = useState(null)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [addSelector, setAddSelector] = useState(false)
  const page = location.pathname.startsWith('/transactions/')
    ? '/transactions'
    : PAGE_META[location.pathname] ? location.pathname : '/dashboard'
  const [pageTitle, PageIcon] = PAGE_META[page]
  const currentDate = dateKey(new Date(), user.timezone)

  const reload = useCallback(async () => {
    setLoadError('')
    setLoading(true)
    try {
      const [categoryList, transactionList, today] = await Promise.all([
        financeApi.categories(),
        fetchAllTransactions(),
        financeApi.daily(currentDate),
      ])
      setCategories(categoryList)
      setTransactions(transactionList)
      setDailySummary(today)
      setRefreshKey(current => current + 1)
    } catch (error) {
      setLoadError(errorText(error, 'Could not load your financial data.'))
    } finally {
      setLoading(false)
    }
  }, [currentDate])

  useEffect(() => { reload() }, [reload])
  useEffect(() => {
    if (!toast) return undefined
    const timeout = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(timeout)
  }, [toast])
  useEffect(() => { setMobileMenu(false) }, [location.pathname])

  const saveTransaction = async (payload, id) => {
    if (id) await financeApi.updateTransaction(id, payload)
    else await financeApi.createTransaction({ ...payload, idempotency_key: crypto.randomUUID() })
    await reload()
    setModal(null)
    setToast({ message: id ? 'Transaction updated.' : 'Transaction saved.', type: 'success' })
  }

  const removeTransaction = async item => {
    if (!window.confirm(`Delete “${item.description}”? This cannot be undone.`)) return
    try {
      await financeApi.deleteTransaction(item.id)
      await reload()
      setModal(null)
      setToast({ message: 'Transaction deleted.', type: 'success' })
    } catch (error) {
      setToast({ message: errorText(error, 'Could not delete the transaction.'), type: 'error' })
    }
  }

  const openAdd = kind => {
    setAddSelector(false)
    setModal({ type: 'transaction', kind })
  }

  const doLogout = async () => {
    try {
      await onLogout()
      navigate('/login')
    } catch (error) {
      setToast({ message: errorText(error, 'Could not sign out.'), type: 'error' })
    }
  }

  const pageProps = {
    user, categories, transactions, dailySummary, loading, loadError, reload, refreshKey,
    setToast: (message, type = 'success') => setToast({ message, type }), setModal, onAdd: openAdd,
    onEdit: item => setModal({ type: 'transaction', kind: item.type, transaction: item }),
    onDetails: item => setModal({ type: 'details', item }),
    onDelete: removeTransaction, onUserUpdated,
  }

  return <div className="app-shell min-h-screen bg-surface font-sans">
    <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
      <Link className="brand sidebar-brand" to="/dashboard"><span className="brand-mark"><WalletCards size={21}/></span><span>Zayd<span className="brand-dot">.</span></span></Link>
      <div className="sidebar-label">YOUR MONEY</div>
      <nav className="side-nav">
        {Object.entries(PAGE_META).map(([path, [label, Icon]]) => <Link key={path} to={path} className={`nav-link ${page === path ? 'active' : ''}`}><Icon size={17}/><span>{label}</span>{path === '/assistant' && <span className="nav-new">AI</span>}</Link>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="side-tip"><Sparkles size={16}/><div><strong>Small steps add up</strong><span>Stay curious about your money.</span></div></div>
        <button className="profile-link" onClick={() => navigate('/settings')}><span className="avatar">{(user.name || 'Z').slice(0, 1).toUpperCase()}</span><span className="profile-copy"><strong>{user.name}</strong><small>Personal account</small></span><MoreHorizontal size={17}/></button>
      </div>
    </aside>
    {mobileMenu && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)}/>}
    <main className="main-area">
      <header className="topbar">
        <button className="mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle navigation"><Menu size={19}/></button>
        <div className="topbar-title"><PageIcon size={17}/><span>{pageTitle}</span></div>
        <div className="topbar-right"><span className="today-label"><CalendarDays size={15}/>{new Intl.DateTimeFormat('en-IN', { timeZone: user.timezone, day: 'numeric', month: 'short' }).format(new Date())}</span><button className="avatar top-avatar" onClick={() => navigate('/settings')} aria-label="Open settings">{(user.name || 'Z').slice(0, 1).toUpperCase()}</button><button className="top-logout" onClick={doLogout} aria-label="Sign out"><LogOut size={16}/></button></div>
      </header>
      <div className="page-content">
        {loadError && <div className="page-alert error-alert" role="alert"><span>{loadError}</span><button onClick={reload}>Try again</button></div>}
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace/>}/>
          <Route path="/home" element={<Navigate to="/dashboard" replace/>}/>
          <Route path="/dashboard" element={<DashboardPage {...pageProps}/>}/>
          <Route path="/activity" element={<ActivityPage {...pageProps}/>}/>
          <Route path="/transactions" element={<TransactionsPage {...pageProps}/>}/>
          <Route path="/transactions/:transactionId" element={<TransactionRoutePage categories={categories} timezone={user.timezone} currency={user.currency} onEdit={pageProps.onEdit} onDelete={removeTransaction}/>}/>
          <Route path="/assistant" element={<AssistantPage {...pageProps}/>}/>
          <Route path="/categories" element={<CategoriesPage {...pageProps}/>}/>
          <Route path="/budgets" element={<BudgetsPage {...pageProps}/>}/>
          <Route path="/analytics" element={<AnalyticsPage {...pageProps}/>}/>
          <Route path="/goals" element={<Navigate to="/savings" replace/>}/>
          <Route path="/savings" element={<GoalsPage {...pageProps}/>}/>
          <Route path="/settings" element={<SettingsPage {...pageProps}/>}/>
          <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
        </Routes>
      </div>
      <MobileNav onAdd={() => setAddSelector(true)} activePath={page}/>
    </main>
    {toast && <div className={`toast ${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>{toast.type === 'error' ? <CircleHelp size={16}/> : <Check size={16}/>}<span>{toast.message}</span><button onClick={() => setToast(null)} aria-label="Dismiss"><X size={14}/></button></div>}
    {addSelector && <Modal title="Add to your day" onClose={() => setAddSelector(false)}><p className="modal-intro">Choose the kind of transaction you want to record.</p><div className="action-choice"><button onClick={() => openAdd('expense')}><span className="choice-icon expense"><ArrowUpIcon/></span><span><strong>Add expense</strong><small>Record money you spent</small></span><ChevronRight size={17}/></button><button onClick={() => openAdd('income')}><span className="choice-icon income"><ArrowDownLeft size={18}/></span><span><strong>Add income</strong><small>Record money you received</small></span><ChevronRight size={17}/></button></div></Modal>}
    {modal?.type === 'transaction' && <TransactionModal key={modal.transaction?.id || modal.kind} kind={modal.kind} transaction={modal.transaction} categories={categories} timezone={user.timezone} onClose={() => setModal(null)} onSave={saveTransaction}/>}
    {modal?.type === 'details' && <TransactionDetailsModal item={modal.item} categories={categories} timezone={user.timezone} currency={user.currency} onClose={() => setModal(null)} onEdit={pageProps.onEdit} onDelete={removeTransaction}/>}
  </div>
}

function ArrowUpIcon() { return <ArrowUpRight size={18}/> }

function MobileNav({ onAdd, activePath }) {
  const items = [['/dashboard', 'Home', Home], ['/activity', 'Activity', Activity]]
  return <nav className="mobile-nav">
    {items.map(([path, label, Icon]) => <Link key={path} to={path} className={activePath === path ? 'active' : ''}><Icon size={19}/><span>{label}</span></Link>)}
    <button className="mobile-add" onClick={onAdd} aria-label="Add transaction"><Plus size={21}/></button>
    <Link to="/assistant" className={activePath === '/assistant' ? 'active' : ''}><Sparkles size={19}/><span>Zayd</span></Link>
    <Link to="/analytics" className={activePath === '/analytics' ? 'active' : ''}><BarChart3 size={19}/><span>Analytics</span></Link>
  </nav>
}

function Modal({ title, children, onClose, wide = false }) {
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19}/></button></header>
      {children}
    </section>
  </div>
}

function TransactionModal({ kind, transaction, categories, timezone, onClose, onSave }) {
  const [activeKind, setActiveKind] = useState(kind)
  const [form, setForm] = useState(() => ({
    amount: transaction ? amountInputValue(transaction.amount_minor) : '',
    description: transaction?.description || '',
    category_id: transaction?.category_id || '',
    payment_method: transaction?.payment_method || 'UPI',
    transaction_date: transaction ? localDateTimeInput(timezone, new Date(transaction.transaction_date)) : localDateTimeInput(timezone),
    notes: transaction?.notes || '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options = categories.filter(category => category.type === activeKind)
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave({ ...form, amount: form.amount, type: activeKind }, transaction?.id)
    } catch (saveError) {
      setError(errorText(saveError, 'Could not save this transaction.'))
    } finally {
      setBusy(false)
    }
  }
  return <Modal title={`${transaction ? 'Edit' : 'Add'} ${activeKind}`} onClose={onClose}>
    <form className="stack-form" onSubmit={submit}>
      <div className="segmented-control"><button type="button" className={activeKind === 'expense' ? 'selected expense-selected' : ''} onClick={() => { setActiveKind('expense'); update('category_id', '') }} disabled={Boolean(transaction)}>Expense</button><button type="button" className={activeKind === 'income' ? 'selected income-selected' : ''} onClick={() => { setActiveKind('income'); update('category_id', '') }} disabled={Boolean(transaction)}>Income</button></div>
      <label>Amount<input required type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={event => update('amount', event.target.value)}/></label>
      <label>Description<input required maxLength={160} placeholder={activeKind === 'expense' ? 'e.g. Lunch with friends' : 'e.g. Monthly stipend'} value={form.description} onChange={event => update('description', event.target.value)}/></label>
      <div className="form-two"><label>Category<select required value={form.category_id} onChange={event => update('category_id', event.target.value)}><option value="">Choose category</option>{options.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Payment method<select value={form.payment_method} onChange={event => update('payment_method', event.target.value)}>{PAYMENT_METHODS.map(method => <option key={method}>{method}</option>)}</select></label></div>
      <label>Date and time<input required type="datetime-local" value={form.transaction_date} onChange={event => update('transaction_date', event.target.value)}/></label>
      <label>Notes <span className="optional-label">Optional</span><textarea rows="2" maxLength={1000} placeholder="Add a note" value={form.notes} onChange={event => update('notes', event.target.value)}/></label>
      {error && <div className="error-message" role="alert">{error}</div>}
      <button className="primary-button full-button" disabled={busy || options.length === 0}>{busy ? 'Saving…' : transaction ? 'Save changes' : 'Save transaction'}<ArrowRight size={16}/></button>
      {!options.length && <div className="inline-hint">Create a {activeKind} category before adding this transaction.</div>}
    </form>
  </Modal>
}

function PageIntro({ eyebrow, title, description, actions }) {
  return <div className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{actions && <div className="intro-actions">{actions}</div>}</div>
}

function MetricCard({ label, value, note, icon: Icon, tone = 'green', change }) {
  return <article className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={18}/></div><div className="metric-label">{label}</div><strong className="metric-value">{value}</strong><div className="metric-note">{change && <span className={change.positive ? 'change-positive' : 'change-negative'}>{change.label}</span>}{note}</div></article>
}

function Panel({ title, subtitle, action, children, className = '' }) {
  return <section className={`panel ${className}`}><header className="panel-header"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</header>{children}</section>
}

function NoData({ icon: Icon = Receipt, title = 'Nothing here yet', text = 'Add your first transaction to see your money picture take shape.' }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={21}/></span><strong>{title}</strong><span>{text}</span></div>
}

class ChartErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return <div className="chart-state chart-state-error" role="alert"><CircleHelp size={20}/><strong>Chart unavailable</strong><span>This chart could not be displayed. Try refreshing the page.</span></div>
    }
    return this.props.children
  }
}

function ChartContent({ loading, error, hasData, emptyTitle, children }) {
  if (loading) return <div className="chart-state" role="status"><Activity size={20}/><span>Loading chart data…</span></div>
  if (error) return <div className="chart-state chart-state-error" role="alert"><CircleHelp size={20}/><strong>Chart data unavailable</strong><span>Try again to reload the chart data.</span></div>
  if (!hasData) return <NoData title={emptyTitle}/>
  return <ChartErrorBoundary>{children}</ChartErrorBoundary>
}

function ChartTooltip({ active, payload, label, currency = 'INR' }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><strong>{label}</strong>{payload.map(item => <span key={item.dataKey} style={{ color: item.color }}><i/>{item.name}: {money(item.value, currency)}</span>)}</div>
}

function DashboardPage({ user, categories, dailySummary, loading, refreshKey, setModal }) {
  const [overview, setOverview] = useState(null)
  const [overviewError, setOverviewError] = useState('')
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [month, setMonth] = useState(dateKey(new Date(), user.timezone).slice(0, 7))
  useEffect(() => {
    let active = true
    setOverviewLoading(true)
    setOverviewError('')
    dashboardApi.overview(month)
      .then(data => { if (active) setOverview(data) })
      .catch(error => { if (active) setOverviewError(errorText(error, 'Could not load the dashboard overview.')) })
      .finally(() => { if (active) setOverviewLoading(false) })
    return () => { active = false }
  }, [month, refreshKey])
  const income = overview?.income_minor || 0
  const expenses = overview?.expenses_minor || 0
  const budget = overview?.budget_overview || { amount_minor: 0, spent_minor: 0 }
  const budgetTotal = budget.amount_minor
  const spentAgainstBudget = budget.spent_minor
  const budgetProgress = budgetTotal ? Math.round(spentAgainstBudget * 100 / budgetTotal) : 0
  const currentMonthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: user.timezone }).format(new Date(`${month}-01T12:00:00`))
  const categoriesForMonth = (overview?.category_breakdown || []).map(item => ({ name: item.name, value: item.amount_minor / 100 }))
  const dailyRows = (overview?.daily_spending || []).map(item => ({
    day: item.date.slice(-2).replace(/^0/, ''),
    expense: item.expenses_minor / 100,
  }))
  const weeklyRows = (overview?.weekly_spending || []).map(item => ({
    day: new Intl.DateTimeFormat('en-IN', { timeZone: user.timezone, weekday: 'short' }).format(new Date(`${item.date}T12:00:00`)),
    expense: item.expenses_minor / 100,
  }))
  const monthlyRows = (overview?.monthly_spending || []).map(item => ({
    month: item.month,
    expense: item.expenses_minor / 100,
    income: item.income_minor / 100,
  }))
  const recent = overview?.recent_transactions || []
  const balanceValue = dailySummary?.closing_balance_minor
  const previousMonth = () => setMonth(current => {
    const [year, value] = current.split('-').map(Number)
    const date = new Date(year, value - 2, 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
  const nextMonth = () => setMonth(current => {
    const [year, value] = current.split('-').map(Number)
    const date = new Date(year, value, 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
  const insightText = overview?.insight || 'Add transactions to see a useful spending insight here.'

  return <div className="page-stack">
    <PageIntro eyebrow="YOUR MONEY, AT A GLANCE" title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}.`} description="A thoughtful view of what came in, what went out, and what’s next." actions={<><div className="month-picker"><button onClick={previousMonth} aria-label="Previous month"><ChevronLeft size={16}/></button><span>{currentMonthLabel}</span><button onClick={nextMonth} aria-label="Next month"><ChevronRight size={16}/></button></div><button className="primary-button compact-button" onClick={() => setModal({ type: 'transaction', kind: 'expense' })}><Plus size={15}/> Add</button></>}/>
    {overviewError && <div className="page-alert error-alert" role="alert">{overviewError}</div>}
    <div className="metric-grid">
      <MetricCard label="Income" value={loading || overviewLoading ? '—' : money(income, user.currency)} note="This month" icon={TrendingUp} tone="green"/>
      <MetricCard label="Expenses" value={loading || overviewLoading ? '—' : money(expenses, user.currency)} note="This month" icon={TrendingDown} tone="coral"/>
      <MetricCard label="Remaining balance" value={balanceValue == null ? '—' : money(balanceValue, user.currency)} note="Calculated from confirmed entries" icon={Wallet} tone="blue"/>
      <MetricCard label="Savings this month" value={money(overview?.net_minor || 0, user.currency)} note="Income less expenses" icon={Activity} tone="gold"/>
    </div>
    <div className="dashboard-grid dashboard-grid-main">
      <Panel title="Daily spending" subtitle={`Expense trend in ${currentMonthLabel}`} className="chart-panel">
        <ChartContent loading={overviewLoading} error={overviewError} hasData={dailyRows.length > 0} emptyTitle="No daily spending yet"><ResponsiveContainer width="100%" height={230}><AreaChart data={dailyRows} margin={{ top: 12, right: 4, left: -22, bottom: 0 }}><defs><linearGradient id="dailyFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#36785a" stopOpacity={0.19}/><stop offset="95%" stopColor="#36785a" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} interval="preserveStartEnd"/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Area name="Expenses" dataKey="expense" stroke="#36785a" fill="url(#dailyFill)" strokeWidth={2} type="monotone" activeDot={{ r: 4 }}/></AreaChart></ResponsiveContainer></ChartContent>
      </Panel>
      <Panel title="Monthly budget" subtitle="Your saved monthly budget limits" action={<Link className="text-link" to="/budgets">Manage <ArrowRight size={14}/></Link>}>
        {budgetTotal ? <div className="dashboard-budget"><div className="dashboard-budget-totals"><span>Spent <strong>{money(spentAgainstBudget, user.currency)}</strong></span><span>Budget <strong>{money(budgetTotal, user.currency)}</strong></span></div><div className="progress-track"><span className={budgetProgress >= 100 ? 'over' : budgetProgress >= 90 ? 'warning' : budgetProgress >= 75 ? 'watch' : ''} style={{ width: `${Math.min(budgetProgress, 100)}%` }}/></div><p>{budgetProgress}% of your monthly category budgets used.</p><Link className="secondary-button" to="/budgets">View budgets</Link></div> : <div className="budget-empty"><div className="budget-ring"><Target size={23}/></div><strong>Give your month a plan</strong><p>Set category limits and keep an eye on how you’re tracking.</p><Link className="secondary-button" to="/budgets">Create a budget</Link></div>}
      </Panel>
    </div>
    <div className="dashboard-grid">
      <Panel title="Weekly spending" subtitle="Daily expenses over the last 7 days" className="chart-panel">
        <ChartContent loading={overviewLoading} error={overviewError} hasData={weeklyRows.length > 0} emptyTitle="No weekly spending yet"><ResponsiveContainer width="100%" height={205}><BarChart data={weeklyRows} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Bar name="Expenses" dataKey="expense" fill="#80a991" radius={[5, 5, 0, 0]} maxBarSize={30}/></BarChart></ResponsiveContainer></ChartContent>
      </Panel>
      <Panel title="Monthly spending" subtitle="Last 6 months" className="chart-panel">
        <ChartContent loading={overviewLoading} error={overviewError} hasData={monthlyRows.length > 0} emptyTitle="No monthly spending yet"><ResponsiveContainer width="100%" height={205}><LineChart data={monthlyRows} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Line name="Expenses" dataKey="expense" stroke="#36785a" strokeWidth={2} dot={{ r: 3, fill: '#36785a' }} type="monotone"/></LineChart></ResponsiveContainer></ChartContent>
      </Panel>
    </div>
    <div className="dashboard-grid">
      <Panel title="Category spending" subtitle={currentMonthLabel}>
        <ChartContent loading={overviewLoading} error={overviewError} hasData={categoriesForMonth.length > 0} emptyTitle="No category data yet"><div className="category-chart-wrap"><ResponsiveContainer width="48%" height={190}><PieChart><Pie data={categoriesForMonth} dataKey="value" nameKey="name" innerRadius={50} outerRadius={76} paddingAngle={3}>{categoriesForMonth.map((item, index) => <Cell key={item.name} fill={CHART_COLORS[index % CHART_COLORS.length]}/>)}</Pie><Tooltip formatter={value => money(Math.round(Number(value) * 100), user.currency)}/></PieChart></ResponsiveContainer><div className="chart-legend">{categoriesForMonth.slice(0, 5).map((item, index) => <div key={item.name}><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}/><span>{item.name}</span><strong>{money(Math.round(item.value * 100), user.currency)}</strong></div>)}</div></div></ChartContent>
      </Panel>
      <Panel title="Income vs expenses" subtitle="This month">
        <ChartContent loading={overviewLoading} error={overviewError} hasData={income > 0 || expenses > 0} emptyTitle="No income or expenses yet"><ResponsiveContainer width="100%" height={190}><ComposedChart data={[{ name: 'This month', income: income / 100, expense: expenses / 100 }]} margin={{ top: 12, right: 5, left: -22, bottom: 0 }}><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Legend iconType="circle" wrapperStyle={{ fontSize: 10 }}/><Bar name="Income" dataKey="income" fill="#73a88a" radius={[5, 5, 0, 0]} maxBarSize={45}/><Bar name="Expenses" dataKey="expense" fill="#d78a73" radius={[5, 5, 0, 0]} maxBarSize={45}/></ComposedChart></ResponsiveContainer></ChartContent>
      </Panel>
    </div>
    <section className="insight-strip"><span className="insight-icon"><Sparkles size={18}/></span><div><span className="eyebrow">A NOTE FROM ZAYD</span><p>{insightText}</p></div><Link className="text-link" to="/assistant">Ask Zayd <ArrowRight size={14}/></Link></section>
    <Panel title="Recent transactions" subtitle="Your latest activity" action={<Link className="text-link" to="/transactions">View all <ArrowRight size={14}/></Link>}>
      <TransactionList items={recent} categories={categories} timezone={user.timezone} currency={user.currency} compact/>
    </Panel>
    <div className="data-footnote"><Shield size={14}/> Dashboard totals and budget progress are calculated from your account records.</div>
  </div>
}

function itemCategoryName(id, list = []) {
  return list.find(item => item.id === id)?.name || 'Other'
}

function TransactionList({ items, categories, timezone, currency, compact = false, onEdit, onDelete, onDetails }) {
  if (!items.length) return <NoData/>
  return <div className={`transaction-list ${compact ? 'compact-list' : ''}`}>
    {items.map(item => {
      const category = categories.find(value => value.id === item.category_id)
      return <article className="transaction-row" key={item.id}>
        <span className={`transaction-mark ${item.type}`}>{item.type === 'income' ? <ArrowDownLeft size={17}/> : <ArrowUpIcon/>}</span>
        <button className="transaction-main" onClick={() => onDetails?.(item)}><strong>{item.description}</strong><span>{category?.name || 'Category'} · {transactionDateLabel(item.transaction_date, timezone)} · {item.payment_method}</span></button>
        <strong className={`transaction-amount ${item.type}`}>{item.type === 'income' ? '+' : '−'}{money(item.amount_minor, currency)}</strong>
        {(onEdit || onDelete) && <div className="row-actions">{onEdit && <button onClick={() => onEdit(item)} aria-label={`Edit ${item.description}`}><Pencil size={15}/></button>}{onDelete && <button onClick={() => onDelete(item)} aria-label={`Delete ${item.description}`}><Trash2 size={15}/></button>}</div>}
      </article>
    })}
  </div>
}

function TransactionDetailsModal({ item, categories, timezone, currency, onClose, onEdit, onDelete }) {
  const category = categories.find(value => value.id === item.category_id)
  return <Modal title="Transaction details" onClose={onClose}>
    <div className="transaction-detail">
      <div className={`detail-amount ${item.type}`}>{item.type === 'income' ? '+' : '−'}{money(item.amount_minor, currency)}</div>
      <h3>{item.description}</h3>
      <span className={`status-pill ${item.status}`}>{item.status}</span>
      <div className="detail-list">
        <div><span>Type</span><strong>{item.type === 'income' ? 'Income' : 'Expense'}</strong></div>
        <div><span>Category</span><strong>{category?.name || 'Category removed'}</strong></div>
        <div><span>Date</span><strong>{transactionDateLabel(item.transaction_date, timezone)} · {new Intl.DateTimeFormat('en-IN', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(new Date(item.transaction_date))}</strong></div>
        <div><span>Payment method</span><strong>{item.payment_method}</strong></div>
        {item.notes && <div><span>Notes</span><strong>{item.notes}</strong></div>}
      </div>
      <div className="detail-actions"><button className="secondary-button" onClick={() => onEdit(item)}><Pencil size={14}/> Edit</button><button className="danger-button" onClick={() => onDelete(item)}><Trash2 size={14}/> Delete</button></div>
    </div>
  </Modal>
}

function TransactionRoutePage({ categories, timezone, currency, onEdit, onDelete }) {
  const { transactionId } = useParams()
  const navigate = useNavigate()
  const [item, setItem] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    financeApi.transaction(transactionId)
      .then(data => { if (active) setItem(data) })
      .catch(requestError => { if (active) setError(errorText(requestError, 'Could not load this transaction.')) })
    return () => { active = false }
  }, [transactionId])
  if (error) return <div className="page-alert error-alert" role="alert">{error}<button onClick={() => navigate('/transactions')}>Back to transactions</button></div>
  if (!item) return <div className="loading-screen">Loading transaction…</div>
  return <TransactionDetailsModal
    item={item}
    categories={categories}
    timezone={timezone}
    currency={currency}
    onClose={() => navigate('/transactions')}
    onEdit={transaction => { onEdit(transaction); navigate('/transactions') }}
    onDelete={async transaction => { await onDelete(transaction); navigate('/transactions') }}
  />
}

function ActivityPage({ user, categories, loading, refreshKey, onAdd, onEdit, onDelete, onDetails }) {
  const [selectedDate, setSelectedDate] = useState(dateKey(new Date(), user.timezone))
  const [summary, setSummary] = useState(null)
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setBusy(true)
    setError('')
    Promise.all([
      financeApi.daily(selectedDate),
      fetchAllTransactions({ start: selectedDate, end: selectedDate }),
    ]).then(([daily, transactions]) => {
      if (!active) return
      setSummary(daily)
      setItems(transactions)
    }).catch(requestError => {
      if (active) setError(errorText(requestError, 'Could not load this day.'))
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [selectedDate, refreshKey])

  const categoriesSummary = useMemo(() => {
    const totals = new Map()
    items.filter(item => item.type === 'expense' && item.status === 'confirmed').forEach(item => totals.set(item.category_id, (totals.get(item.category_id) || 0) + item.amount_minor))
    return [...totals.entries()].map(([id, total]) => ({ name: itemCategoryName(id, categories), total })).sort((a, b) => b.total - a.total)
  }, [items, categories])
  const highest = items.filter(item => item.type === 'expense' && item.status === 'confirmed').sort((a, b) => b.amount_minor - a.amount_minor)[0]
  const shiftDate = delta => {
    const next = new Date(`${selectedDate}T12:00:00`)
    next.setDate(next.getDate() + delta)
    setSelectedDate(dateKey(next, user.timezone))
  }

  return <div className="page-stack">
    <PageIntro eyebrow="ONE DAY AT A TIME" title="Daily activity" description="A clear, complete picture of what happened with your money." actions={<button className="primary-button compact-button" onClick={() => onAdd('expense')}><Plus size={16}/> Add transaction</button>}/>
    <div className="date-nav"><button onClick={() => shiftDate(-1)} aria-label="Previous day"><ChevronLeft size={18}/></button><label><CalendarDays size={16}/><input type="date" value={selectedDate} onChange={event => setSelectedDate(event.target.value)}/></label><button onClick={() => shiftDate(1)} aria-label="Next day"><ChevronRight size={18}/></button><button className="today-button" onClick={() => setSelectedDate(dateKey(new Date(), user.timezone))}>Today</button><span className="date-readable">{new Intl.DateTimeFormat('en-IN', { timeZone: user.timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${selectedDate}T12:00:00`))}</span></div>
    {error && <div className="page-alert error-alert" role="alert">{error}</div>}
    <div className="metric-grid activity-metrics">
      <MetricCard label="Income" value={busy ? '—' : money(summary?.income_minor, user.currency)} note="Confirmed today" icon={TrendingUp} tone="green"/>
      <MetricCard label="Expenses" value={busy ? '—' : money(summary?.expenses_minor, user.currency)} note="Confirmed today" icon={TrendingDown} tone="coral"/>
      <MetricCard label="Net cash flow" value={busy ? '—' : money(summary?.net_minor, user.currency)} note="Income minus expenses" icon={Activity} tone="blue"/>
      <MetricCard label="Closing balance" value={busy ? '—' : money(summary?.closing_balance_minor, user.currency)} note="Calculated from confirmed entries" icon={Wallet} tone="gold"/>
    </div>
    <div className="dashboard-grid activity-grid">
      <Panel title="Transactions" subtitle={`${items.length} entries on this date`} action={<div className="button-pair"><button className="secondary-button small-button" onClick={() => onAdd('income')}><Plus size={14}/> Income</button><button className="primary-button compact-button" onClick={() => onAdd('expense')}><Plus size={14}/> Expense</button></div>}>
        <TransactionList items={items} categories={categories} timezone={user.timezone} currency={user.currency} onEdit={onEdit} onDelete={onDelete} onDetails={onDetails}/>
      </Panel>
      <div className="side-panels">
        <Panel title="Category breakdown" subtitle="Expenses for this day">{categoriesSummary.length ? <div className="breakdown-list">{categoriesSummary.map((item, index) => <div className="breakdown-row" key={item.name}><span className="breakdown-dot" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}/><span>{item.name}</span><strong>{money(item.total, user.currency)}</strong></div>)}</div> : <NoData title="No expenses for this date"/>}</Panel>
        <Panel title="Highest expense" subtitle="Largest confirmed expense">{highest ? <div className="highest-expense"><span className="metric-icon coral"><TrendingDown size={18}/></span><div><strong>{highest.description}</strong><span>{itemCategoryName(highest.category_id, categories)}</span></div><b>{money(highest.amount_minor, user.currency)}</b></div> : <NoData icon={TrendingDown} title="No expenses to compare"/>}</Panel>
      </div>
    </div>
    <div className="data-footnote"><Shield size={14}/> Closing balance is calculated from your configured opening balance and confirmed transactions, not your bank balance.</div>
  </div>
}

function TransactionsPage({ user, categories, transactions: initialItems, loading, setToast, onEdit, onDelete, onDetails, setModal }) {
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('')
  const [category, setCategory] = useState('')
  const [payment, setPayment] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [sort, setSort] = useState('newest')
  const [items, setItems] = useState(initialItems)
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const pageSize = 10

  useEffect(() => setItems(initialItems), [initialItems])
  const applyFilters = async event => {
    event?.preventDefault()
    setBusy(true)
    try {
      const data = await fetchAllTransactions({ ...(kind ? { kind } : {}), ...(category ? { category_id: category } : {}), ...(payment ? { payment_method: payment } : {}), ...(start ? { start } : {}), ...(end ? { end } : {}) })
      setItems(data)
      setPage(1)
    } catch (error) {
      setToast(errorText(error, 'Could not load transactions.'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const result = items.filter(item => !q || item.description.toLowerCase().includes(q) || itemCategoryName(item.category_id, categories).toLowerCase().includes(q))
    result.sort((a, b) => sort === 'oldest' ? new Date(a.transaction_date) - new Date(b.transaction_date) : sort === 'amount-high' ? b.amount_minor - a.amount_minor : sort === 'amount-low' ? a.amount_minor - b.amount_minor : new Date(b.transaction_date) - new Date(a.transaction_date))
    return result
  }, [items, search, categories, sort])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentItems = filtered.slice((page - 1) * pageSize, page * pageSize)

  return <div className="page-stack">
    <PageIntro eyebrow="EVERY ENTRY, IN ONE PLACE" title="Transactions" description="Search, filter, and keep your daily money record up to date." actions={<button className="primary-button compact-button" onClick={() => setModal({ type: 'transaction', kind: 'expense' })}><Plus size={16}/> Add transaction</button>}/>
    <Panel title="Your transactions" subtitle={`${filtered.length} matching entries`} className="transactions-panel">
      <form className="filter-toolbar" onSubmit={applyFilters}>
        <label className="search-field"><Search size={16}/><input placeholder="Search descriptions or categories" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }}/></label>
        <select aria-label="Transaction type" value={kind} onChange={event => setKind(event.target.value)}><option value="">All types</option><option value="expense">Expenses</option><option value="income">Income</option></select>
        <select aria-label="Category" value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.filter(item => !kind || item.type === kind).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <select aria-label="Payment method" value={payment} onChange={event => setPayment(event.target.value)}><option value="">All methods</option>{PAYMENT_METHODS.map(item => <option key={item}>{item}</option>)}</select>
        <div className="date-filter"><input aria-label="Start date" type="date" value={start} onChange={event => setStart(event.target.value)}/><span>to</span><input aria-label="End date" type="date" value={end} onChange={event => setEnd(event.target.value)}/></div>
        <select aria-label="Sort transactions" value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="amount-high">Highest amount</option><option value="amount-low">Lowest amount</option></select>
        <button className="secondary-button small-button" type="submit"><Filter size={14}/>{busy ? 'Loading…' : 'Apply'}</button>
      </form>
      {loading && !items.length ? <div className="skeleton-list"><div/><div/><div/><div/></div> : <TransactionList items={currentItems} categories={categories} timezone={user.timezone} currency={user.currency} onEdit={onEdit} onDelete={onDelete} onDetails={onDetails}/>}
      {filtered.length > pageSize && <div className="pagination"><span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span><div><button disabled={page === 1} onClick={() => setPage(current => current - 1)} aria-label="Previous page"><ChevronLeft size={16}/></button><span>{page} / {pageCount}</span><button disabled={page === pageCount} onClick={() => setPage(current => current + 1)} aria-label="Next page"><ChevronRight size={16}/></button></div></div>}
    </Panel>
    <div className="data-footnote"><Shield size={14}/> Transaction search and filters use your real account data. Only the current filtered result set is searched.</div>
  </div>
}

function AssistantPage({ user, categories, setToast, reload }) {
  const [threads, setThreads] = useState([])
  const [activeId, setActiveId] = useState('')
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    assistantApi.conversations()
      .then(items => {
        if (!active) return
        setThreads(items)
        if (items.length) setActiveId(items[0].id)
      })
      .catch(requestError => { if (active) setError(errorText(requestError, 'Could not load conversation history.')) })
    return () => { active = false }
  }, [user.id])
  useEffect(() => {
    if (!activeId) {
      setMessages([])
      return undefined
    }
    let active = true
    assistantApi.messages(activeId)
      .then(items => { if (active) setMessages(items) })
      .catch(requestError => { if (active) setError(errorText(requestError, 'Could not load this conversation.')) })
    return () => { active = false }
  }, [activeId])
  const newConversation = async () => {
    setError('')
    try {
      const conversation = await assistantApi.createConversation()
      setThreads(current => [conversation, ...current])
      setActiveId(conversation.id)
      setMessages([])
    } catch (requestError) {
      setError(errorText(requestError, 'Could not start a conversation.'))
    }
  }
  const send = async text => {
    const message = (text || input).trim()
    if (!message || busy) return
    setInput('')
    setBusy(true)
    setError('')
    try {
      let id = activeId
      if (!id) {
        const conversation = await assistantApi.createConversation()
        id = conversation.id
        setActiveId(id)
        setThreads(current => [conversation, ...current])
      }
      const response = await assistantApi.sendMessage(id, { message })
      setMessages(current => [...current, response.user_message, response.assistant_message])
      setThreads(await assistantApi.conversations())
    } catch (requestError) {
      setError(`${errorText(requestError, 'Could not connect to Zayd AI.')} No transaction was created.`)
    } finally {
      setBusy(false)
    }
  }
  const confirmPreview = async preview => {
    try {
      const response = await assistantApi.confirm(activeId, preview.preview_id)
      setMessages(current => current.map(message => message.transaction_preview?.preview_id === preview.preview_id
        ? { ...message, transaction_preview: response.preview }
        : message))
      setToast('Transaction confirmed and saved.')
      await reload()
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not confirm the transaction.'), 'error')
    }
  }
  const cancelPreview = async preview => {
    try {
      const response = await assistantApi.cancel(activeId, preview.preview_id)
      setMessages(current => current.map(message => message.transaction_preview?.preview_id === preview.preview_id
        ? { ...message, transaction_preview: response.preview }
        : message))
      setToast('Transaction preview cancelled. No transaction was created.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not cancel this preview.'), 'error')
    }
  }

  return <div className="page-stack">
    <PageIntro eyebrow="YOUR MONEY, IN A CONVERSATION" title="Talk it through with Zayd." description="Ask questions about your money or describe a transaction in plain language."/>
    <div className="assistant-layout">
      <aside className="conversation-sidebar">
        <button className="primary-button full-button" onClick={newConversation}><Plus size={16}/> New conversation</button>
        <div className="conversation-label">RECENT</div>
        {threads.length ? threads.map(thread => <button key={thread.id} className={`conversation-link ${activeId === thread.id ? 'selected' : ''}`} onClick={() => { setActiveId(thread.id); setError('') }}><MessageCircle size={15}/><span>{thread.title}</span></button>) : <p className="conversation-empty">Your conversations will appear here.</p>}
      </aside>
      <section className="chat-panel">
        <header className="chat-header"><span className="assistant-avatar"><Sparkles size={18}/></span><div><strong>Zayd</strong><span><i/> Personal money assistant</span></div><span className="local-history">Private account history</span></header>
        <div className="chat-scroll">
          {!messages.length ? <div className="chat-welcome"><span className="assistant-avatar large"><Sparkles size={23}/></span><h2>What would you like to understand?</h2><p>Ask a question about your finances or tell me about an income or expense.</p><div className="suggested-prompts">{['How much did I spend today?', 'Which category did I spend the most on?', 'Compare this month with last month.', 'How much money do I have remaining?', 'I spent ₹150 on lunch.', 'I received ₹2,000 from my parents.'].map(prompt => <button key={prompt} onClick={() => send(prompt)}>{prompt}<ArrowUpRightIcon/></button>)}</div><div className="backend-note"><Shield size={14}/> Transaction previews are never saved until you confirm them. Account questions use confirmed transaction data.</div></div> : messages.map(message => <div key={message.id} className={`chat-message ${message.role}`}><span className="message-avatar">{message.role === 'assistant' ? <Sparkles size={14}/> : (user.name || 'Z').slice(0, 1).toUpperCase()}</span><div className="message-body"><div>{message.content}</div>{message.transaction_preview && <TransactionPreview preview={message.transaction_preview} categories={categories} onConfirm={confirmPreview} onCancel={cancelPreview}/>}</div></div>)}
          {busy && <div className="chat-message assistant"><span className="message-avatar"><Sparkles size={14}/></span><div className="typing-indicator"><i/><i/><i/></div></div>}
        </div>
        {error && <div className="error-message chat-error" role="alert">{error}</div>}
        <form className="chat-composer" onSubmit={event => { event.preventDefault(); send() }}><textarea rows="1" value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send() } }} placeholder="Message Zayd…" aria-label="Message Zayd"/><button className="send-button" disabled={busy || !input.trim()} aria-label="Send message"><Send size={17}/></button><span>Enter to send · Shift + Enter for a new line</span></form>
      </section>
    </div>
  </div>
}

function ArrowUpRightIcon() { return <ArrowRight size={14}/> }

function TransactionPreview({ preview, categories, onConfirm, onCancel }) {
  const category = categories.find(item => item.id === preview.category_id)
  const [busy, setBusy] = useState(false)
  const confirm = async () => {
    setBusy(true)
    try { await onConfirm(preview) } finally { setBusy(false) }
  }
  const confirmed = preview.status === 'confirmed'
  const cancelled = preview.status === 'cancelled'
  return <div className="preview-card"><div className="preview-heading"><span><Receipt size={15}/> {confirmed ? 'Transaction saved' : cancelled ? 'Preview cancelled' : 'Transaction preview · not saved'}</span><strong>{money(preview.amount_minor ?? amountMinor(preview.amount))}</strong></div><p>{preview.description || 'New transaction'} · {category?.name || preview.category_name || 'Category needed'}</p>{!confirmed && !cancelled && <div className="preview-actions"><button className="secondary-button small-button" onClick={onCancel} disabled={busy}>Cancel</button><button className="primary-button compact-button" onClick={confirm} disabled={busy || !preview.category_id}>{busy ? 'Saving…' : 'Confirm and save'}</button></div>}</div>
}

function CategoriesPage({ categories, reload, setToast }) {
  const [kind, setKind] = useState('expense')
  const [modal, setModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const visible = categories.filter(item => item.type === kind)
  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const payload = { name: form.get('name'), type: kind, icon: 'shapes', color: form.get('color') || '#36785a' }
    try {
      if (modal?.category) await financeApi.updateCategory(modal.category.id, { name: payload.name, color: payload.color })
      else await financeApi.createCategory(payload)
      await reload()
      setModal(null)
      setToast(modal?.category ? 'Category updated.' : 'Category created.')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not save category.'))
    } finally { setBusy(false) }
  }
  const remove = async category => {
    const target = categories.find(item => item.type === category.type && item.name === (category.type === 'expense' ? 'Other' : 'Other Income') && item.id !== category.id)
    const used = category.transaction_count > 0
    if (used && !target) { setToast('This category has transactions and no reassignable fallback category.', 'error'); return }
    const confirmation = used
      ? window.confirm(`Move ${category.transaction_count} transaction(s) to “${target.name}” and delete this category?`)
      : window.confirm(`Delete the “${category.name}” category?`)
    if (!confirmation) return
    try {
      await financeApi.deleteCategory(category.id, used ? target.id : null)
      await reload()
      setToast('Category deleted.')
    } catch (requestError) { setToast(errorText(requestError, 'Could not delete category.'), 'error') }
  }
  return <div className="page-stack">
    <PageIntro eyebrow="MAKE IT YOURS" title="Categories" description="Organize expenses and income with categories that make sense to you." actions={<button className="primary-button compact-button" onClick={() => setModal({})}><Plus size={16}/> Add category</button>}/>
    <Panel title="Your categories" subtitle={`${visible.length} ${kind} categories`} action={<div className="segmented-control compact-segment"><button className={kind === 'expense' ? 'selected' : ''} onClick={() => setKind('expense')}>Expenses</button><button className={kind === 'income' ? 'selected' : ''} onClick={() => setKind('income')}>Income</button></div>}>
      <div className="category-grid">{visible.map((category, index) => <article className="category-card" key={category.id}><span className="category-symbol" style={{ background: `${category.color}18`, color: category.color }}><CategoryIcon name={category.icon}/></span><div className="category-card-copy"><strong>{category.name}</strong><span>{category.transaction_count || 0} transactions {category.is_default ? '· default' : ''}</span></div><div className="row-actions"><button onClick={() => setModal({ category })} aria-label={`Edit ${category.name}`}><Pencil size={15}/></button><button onClick={() => remove(category)} aria-label={`Delete ${category.name}`}><Trash2 size={15}/></button></div></article>)}</div>
      {!visible.length && <NoData icon={ShoppingBag} title={`No ${kind} categories`} text="Create a category to organize your money."/>}
    </Panel>
    {modal && <Modal title={modal.category ? 'Edit category' : 'New category'} onClose={() => { setModal(null); setError('') }}><form className="stack-form" onSubmit={submit}><label>Category name<input name="name" required maxLength={50} defaultValue={modal.category?.name || ''} placeholder="e.g. Home supplies"/></label><label>Color<input name="color" type="color" defaultValue={modal.category?.color || '#36785a'}/></label>{error && <div role="alert" className="error-message">{error}</div>}<button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Save category'}<ArrowRight size={16}/></button><p className="form-note">Your categories are saved to your Zayd account.</p></form></Modal>}
  </div>
}

function CategoryIcon({ name }) {
  const Icon = name === 'gift' ? Gift : name === 'wallet' ? Wallet : name === 'receipt' ? Receipt : ShoppingBag
  return <Icon size={18}/>
}

function BudgetsPage({ categories, user, refreshKey, setToast }) {
  const [budgets, setBudgets] = useState([])
  const [editing, setEditing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reload = async () => {
    setLoading(true)
    setError('')
    try { setBudgets(await budgetApi.list()) }
    catch (requestError) { setError(errorText(requestError, 'Could not load budgets.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { reload() }, [refreshKey, user.id])
  const save = async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      category_id: form.get('category_id'),
      amount: form.get('amount'),
      period: form.get('period'),
    }
    setBusy(true)
    setError('')
    try {
      if (editing?.id) await budgetApi.update(editing.id, payload)
      else await budgetApi.create(payload)
      await reload()
      setEditing(null)
      setToast(editing?.id ? 'Budget updated.' : 'Budget created.')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not save budget.'))
    } finally { setBusy(false) }
  }
  const deleteBudget = async item => {
    if (!window.confirm(`Delete the ${item.period} budget for “${item.category_name || item.name}”?`)) return
    try {
      await budgetApi.remove(item.id)
      await reload()
      setToast('Budget deleted.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not delete budget.'), 'error')
    }
  }
  const budgetTotal = budgets.filter(item => item.period === 'monthly').reduce((sum, item) => sum + item.amount_minor, 0)
  const spentTotal = budgets.filter(item => item.period === 'monthly').reduce((sum, item) => sum + item.spent_minor, 0)

  return <div className="page-stack">
    <PageIntro eyebrow="SPEND WITH INTENTION" title="Budgets" description="Set category limits and see how your actual spending compares." actions={<button className="primary-button compact-button" onClick={() => setEditing({})}><Plus size={16}/> New budget</button>}/>
    {error && <div className="page-alert error-alert" role="alert">{error}<button onClick={reload}>Try again</button></div>}
    <div className="budget-summary-row"><div><span>Plan period</span><strong>Weekly and monthly</strong></div><div><span>Monthly budgeted</span><strong>{money(budgetTotal, user.currency)}</strong></div><div><span>Spent this month</span><strong>{money(spentTotal, user.currency)}</strong></div></div>
    <Panel title="Category budgets" subtitle="Progress updates from confirmed expenses">
      {loading ? <div className="skeleton-block"/> : !budgets.length ? <NoData icon={Wallet} title="No budgets set" text="Add a category budget to give your spending a helpful boundary."/> : <div className="budget-list">{budgets.map(item => {
        const category = categories.find(value => value.id === item.category_id)
        const spent = item.spent_minor
        const percent = item.percent_used
        const status = percent >= 100 ? 'over' : percent >= 90 ? 'warning' : percent >= 75 ? 'watch' : 'healthy'
        return <article className="budget-item" key={item.id}><div className="budget-item-head"><span className="category-symbol" style={{ background: `${category?.color || '#36785a'}18`, color: category?.color || '#36785a' }}><CategoryIcon name={category?.icon}/></span><div className="budget-name"><strong>{category?.name || item.category_name || item.name || 'All expenses'}</strong><span>{item.period === 'monthly' ? 'Monthly budget' : 'Weekly budget'}</span></div><div className="budget-totals"><strong>{money(spent, user.currency)} <span>/ {money(item.amount_minor, user.currency)}</span></strong><small className={`budget-state ${status}`}>{percent}% used{percent >= 100 ? ' · over budget' : percent >= 90 ? ' · nearly reached' : percent >= 75 ? ' · keep an eye on it' : ''}</small></div><div className="row-actions"><button onClick={() => setEditing(item)} aria-label="Edit budget"><Pencil size={15}/></button><button onClick={() => deleteBudget(item)} aria-label="Delete budget"><Trash2 size={15}/></button></div></div><div className="progress-track"><span className={status} style={{ width: `${Math.min(percent, 100)}%` }}/></div></article>
      })}</div>}
    </Panel>
    {editing && <Modal title={editing.id ? 'Edit budget' : 'Create a budget'} onClose={() => setEditing(null)}><form className="stack-form" onSubmit={save}><label>Expense category<select name="category_id" required defaultValue={editing.category_id || ''}><option value="">Choose category</option>{categories.filter(item => item.type === 'expense').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><div className="form-two"><label>Budget period<select name="period" defaultValue={editing.period || 'monthly'}><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><label>Budget limit (₹)<input name="amount" type="number" min="0.01" step="0.01" required defaultValue={editing.amount_minor ? amountInputValue(editing.amount_minor) : ''} placeholder="e.g. 5000"/></label></div>{error && <div className="error-message" role="alert">{error}</div>}<div className="inline-hint">Progress is calculated from confirmed expenses in your account.</div><button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Save budget'}</button></form></Modal>}
  </div>
}

function GoalsPage({ user, refreshKey, setToast }) {
  const [goals, setGoals] = useState([])
  const [editing, setEditing] = useState(null)
  const [contributing, setContributing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reload = async () => {
    setLoading(true)
    setError('')
    try { setGoals(await savingsApi.list()) }
    catch (requestError) { setError(errorText(requestError, 'Could not load savings goals.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { reload() }, [refreshKey, user.id])
  const save = async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      name: form.get('name'),
      target_amount: form.get('target'),
      target_date: form.get('target_date') || null,
    }
    setBusy(true)
    setError('')
    try {
      if (editing?.id) await savingsApi.update(editing.id, payload)
      else await savingsApi.create(payload)
      await reload()
      setEditing(null)
      setToast(editing?.id ? 'Savings goal updated.' : 'Savings goal created.')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not save savings goal.'))
    } finally { setBusy(false) }
  }
  const contribute = async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await savingsApi.contribute(contributing.id, {
        amount: form.get('amount'),
        note: form.get('note') || null,
      })
      await reload()
      setContributing(null)
      setToast('Savings contribution added.')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not add contribution.'))
    } finally { setBusy(false) }
  }
  const remove = async goal => {
    if (!window.confirm(`Delete the “${goal.name}” goal?`)) return
    try {
      await savingsApi.remove(goal.id)
      await reload()
      setToast('Savings goal deleted.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not delete goal.'), 'error')
    }
  }
  return <div className="page-stack">
    <PageIntro eyebrow="MAKE ROOM FOR WHAT MATTERS" title="Savings goals" description="Turn the things you care about into steady, trackable progress." actions={<button className="primary-button compact-button" onClick={() => setEditing({})}><Plus size={16}/> Create goal</button>}/>
    {error && <div className="page-alert error-alert" role="alert">{error}<button onClick={reload}>Try again</button></div>}
    {loading ? <div className="skeleton-block"/> : goals.length ? <div className="goal-grid">{goals.map((goal, index) => {
      const progress = goal.target_minor ? Math.min(100, Math.round(goal.saved_minor * 100 / goal.target_minor)) : 0
      const remaining = Math.max(0, goal.target_minor - goal.saved_minor)
      return <article className="goal-card" key={goal.id}><div className={`goal-art goal-art-${index % 3}`}><span><Flag size={19}/></span><div><small>SAVING TOWARD</small><strong>{goal.name}</strong></div></div><div className="goal-values"><div><span>Saved so far</span><strong>{money(goal.saved_minor, user.currency)}</strong></div><div><span>Target</span><strong>{money(goal.target_minor, user.currency)}</strong></div></div><div className="progress-track"><span style={{ width: `${progress}%` }}/></div><div className="goal-progress"><strong>{progress}%</strong><span>{remaining ? `${money(remaining, user.currency)} to go` : 'Goal reached'}</span></div><div className="goal-footer"><span>{goal.target_date ? `Target ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: user.timezone }).format(new Date(`${goal.target_date}T12:00:00`))}` : 'No target date'}</span><div className="row-actions"><button onClick={() => setContributing(goal)} aria-label={`Add contribution to ${goal.name}`} title="Add contribution"><Plus size={15}/></button><button onClick={() => setEditing(goal)} aria-label={`Edit ${goal.name}`}><Pencil size={15}/></button><button onClick={() => remove(goal)} aria-label={`Delete ${goal.name}`}><Trash2 size={15}/></button></div></div></article>
    })}</div> : <Panel title="Your goals"><NoData icon={Target} title="Make your first savings goal" text="Whether it’s a trip or a rainy-day fund, start with a target that feels right."/></Panel>}
    {editing && <Modal title={editing.id ? 'Edit savings goal' : 'Create a savings goal'} onClose={() => setEditing(null)}><form className="stack-form" onSubmit={save}><label>Goal name<input name="name" required maxLength={80} defaultValue={editing.name || ''} placeholder="e.g. Weekend getaway"/></label><label>Target amount (₹)<input name="target" type="number" step="0.01" min="0.01" required defaultValue={editing.target_minor ? amountInputValue(editing.target_minor) : ''}/></label><label>Target date <span className="optional-label">Optional</span><input name="target_date" type="date" defaultValue={editing.target_date || ''}/></label>{error && <div className="error-message" role="alert">{error}</div>}<div className="inline-hint">Record saved amounts as explicit contributions; contributions do not alter your calculated account balance.</div><button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Save goal'}</button></form></Modal>}
    {contributing && <Modal title={`Add to ${contributing.name}`} onClose={() => setContributing(null)}><form className="stack-form" onSubmit={contribute}><label>Contribution amount (₹)<input name="amount" type="number" step="0.01" min="0.01" required autoFocus/></label><label>Note <span className="optional-label">Optional</span><input name="note" maxLength={300} placeholder="e.g. Monthly savings"/></label>{error && <div className="error-message" role="alert">{error}</div>}<button className="primary-button full-button" disabled={busy}>{busy ? 'Saving…' : 'Add contribution'}</button></form></Modal>}
  </div>
}

function AnalyticsPage({ user, transactions, categories, loading }) {
  const [range, setRange] = useState('6m')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [report, setReport] = useState(null)
  const [reportLoading, setReportLoading] = useState(true)
  const [reportError, setReportError] = useState('')
  const [reportRetry, setReportRetry] = useState(0)
  const bounds = useMemo(() => getRangeBounds(range, start, end, user.timezone), [range, start, end, user.timezone])
  useEffect(() => {
    let active = true
    setReportLoading(true)
    setReportError('')
    analyticsApi.summary({ start: bounds.start || undefined, end: bounds.end || undefined })
      .then(data => { if (active) setReport(data) })
      .catch(error => { if (active) setReportError(errorText(error, 'Could not load analytics.')) })
      .finally(() => { if (active) setReportLoading(false) })
    return () => { active = false }
  }, [bounds.start, bounds.end, reportRetry])
  const scoped = useMemo(() => transactions.filter(item => {
    const key = dateKey(item.transaction_date, user.timezone)
    return (!bounds.start || key >= bounds.start) && (!bounds.end || key <= bounds.end)
  }), [transactions, bounds, user.timezone])
  const monthlyData = (report?.monthly || []).map(item => ({
    month: item.month,
    income: item.income_minor / 100,
    expense: item.expenses_minor / 100,
  }))
  const yearlyData = (report?.yearly || []).map(item => ({
    year: item.year,
    expense: item.expenses_minor / 100,
  }))
  const comparisonRows = monthlyData.slice(-2)
  const dailyData = (report?.daily || []).map(item => ({ day: item.date, expense: item.expenses_minor / 100 }))
  const incomes = report?.income_minor || 0
  const expenses = report?.expenses_minor || 0
  const categoryData = (report?.category_breakdown || []).map(item => ({ name: item.name, value: item.amount_minor / 100 }))
  const highestDays = (report?.highest_spending_days || []).map(item => ({ date: item.date, value: item.amount_minor })).slice(0, 5)

  const exportCsv = () => {
    const rows = [['Date', 'Description', 'Type', 'Category', 'Payment method', 'Amount', 'Status'], ...scoped.map(item => [
      dateKey(item.transaction_date, user.timezone), item.description, item.type,
      itemCategoryName(item.category_id, categories), item.payment_method,
      (item.amount_minor / 100).toFixed(2), item.status,
    ])]
    const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = `zayd-transactions-${bounds.start || 'all'}-${bounds.end || 'today'}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  const printReport = () => window.print()

  return <div className="page-stack">
    <PageIntro eyebrow="SEE THE BIGGER PICTURE" title="Analytics & reports" description="Explore how your money moves and spot the patterns worth noticing." actions={<div className="button-pair"><button className="secondary-button small-button" onClick={exportCsv}><Download size={15}/> Export CSV</button><button className="secondary-button small-button" onClick={printReport}><FileText size={15}/> Save as PDF</button></div>}/>
    <Panel title="Report range" subtitle="Use your confirmed account transactions"><div className="report-filters"><select value={range} onChange={event => setRange(event.target.value)}><option value="1m">This month</option><option value="3m">Last 3 months</option><option value="6m">Last 6 months</option><option value="12m">Last 12 months</option><option value="custom">Custom range</option></select>{range === 'custom' && <><label>From<input type="date" value={start} onChange={event => setStart(event.target.value)}/></label><label>To<input type="date" value={end} onChange={event => setEnd(event.target.value)}/></label></>}<span>{loading || reportLoading ? 'Updating…' : `${report?.transaction_count || 0} transactions included`}</span></div></Panel>
    {reportError && <div className="page-alert error-alert" role="alert"><span>{reportError}</span><button onClick={() => setReportRetry(current => current + 1)}>Try again</button></div>}
    <div className="metric-grid analytics-metrics"><MetricCard label="Income" value={money(incomes, user.currency)} note="Selected period" icon={TrendingUp} tone="green"/><MetricCard label="Expenses" value={money(expenses, user.currency)} note="Selected period" icon={TrendingDown} tone="coral"/><MetricCard label="Net cash flow" value={money(report?.net_minor || 0, user.currency)} note="Selected period" icon={Activity} tone="blue"/><MetricCard label="Savings rate" value={`${report?.savings_rate_percent || 0}%`} note="Net income ÷ income" icon={Target} tone="gold"/></div>
    <div className="dashboard-grid">
      <Panel title="Monthly spending" subtitle="Expense totals in the selected range" className="chart-panel"><ChartContent loading={reportLoading} error={reportError} hasData={monthlyData.length > 0} emptyTitle="No monthly spending in this range"><ResponsiveContainer width="100%" height={235}><AreaChart data={monthlyData}><defs><linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#36785a" stopOpacity={0.2}/><stop offset="100%" stopColor="#36785a" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Area name="Expenses" dataKey="expense" stroke="#36785a" fill="url(#analyticsFill)" strokeWidth={2} type="monotone"/></AreaChart></ResponsiveContainer></ChartContent></Panel>
      <Panel title="Income vs expenses" subtitle="Selected period"><ChartContent loading={reportLoading} error={reportError} hasData={monthlyData.length > 0} emptyTitle="No income or expenses in this range"><ResponsiveContainer width="100%" height={235}><BarChart data={monthlyData}><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Legend iconType="circle" wrapperStyle={{ fontSize: 10 }}/><Bar dataKey="income" name="Income" fill="#76a78a" radius={[4, 4, 0, 0]}/><Bar dataKey="expense" name="Expenses" fill="#d88c75" radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></ChartContent></Panel>
    </div>
    <div className="dashboard-grid">
      <Panel title="Category breakdown" subtitle="Expense categories in range"><ChartContent loading={reportLoading} error={reportError} hasData={categoryData.length > 0} emptyTitle="No category data in this range"><div className="category-chart-wrap"><ResponsiveContainer width="45%" height={210}><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={3}>{categoryData.map((item, index) => <Cell key={item.name} fill={CHART_COLORS[index % CHART_COLORS.length]}/>)}</Pie><Tooltip formatter={value => money(Math.round(Number(value) * 100), user.currency)}/></PieChart></ResponsiveContainer><div className="chart-legend">{categoryData.slice(0, 6).map((item, index) => <div key={item.name}><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}/><span>{item.name}</span><strong>{money(Math.round(item.value * 100), user.currency)}</strong></div>)}</div></div></ChartContent></Panel>
      <Panel title="Highest spending days" subtitle="Days with the largest expense total">{highestDays.length ? <div className="breakdown-list">{highestDays.map(item => <div className="breakdown-row" key={item.date}><span className="rank-number">{highestDays.indexOf(item) + 1}</span><span>{new Intl.DateTimeFormat('en-IN', { timeZone: user.timezone, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${item.date}T12:00:00`))}</span><strong>{money(item.value, user.currency)}</strong></div>)}</div> : <NoData title="No spending days yet"/>}</Panel>
    </div>
    <Panel title="Month-to-month comparison" subtitle="Income and expenses for the last two months in range">
      {comparisonRows.length ? <div className="comparison-grid">{comparisonRows.map(item => <div className="comparison-month" key={item.month}><strong>{item.month}</strong><div><span>Income</span><b className="comparison-income">{money(Math.round(item.income * 100), user.currency)}</b></div><div><span>Expenses</span><b>{money(Math.round(item.expense * 100), user.currency)}</b></div><div><span>Net</span><b>{money(Math.round((item.income - item.expense) * 100), user.currency)}</b></div></div>)}</div> : <NoData title="Not enough monthly data to compare"/>}
    </Panel>
    <div className="dashboard-grid">
      <Panel title="Yearly spending" subtitle="Expense totals by calendar year"><ChartContent loading={reportLoading} error={reportError} hasData={yearlyData.length > 0} emptyTitle="No yearly spending yet"><ResponsiveContainer width="100%" height={220}><BarChart data={yearlyData}><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="year" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Bar dataKey="expense" name="Expenses" fill="#80a991" radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></ChartContent></Panel>
      <Panel title="Savings trend" subtitle="Income less expenses by month"><ChartContent loading={reportLoading} error={reportError} hasData={monthlyData.length > 0} emptyTitle="No savings trend yet"><ResponsiveContainer width="100%" height={220}><LineChart data={monthlyData.map(item => ({ ...item, net: item.income - item.expense }))}><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Line dataKey="net" name="Net cash flow" stroke="#6688a1" strokeWidth={2} dot={{ r: 3 }}/></LineChart></ResponsiveContainer></ChartContent></Panel>
    </div>
    <Panel title="Daily spending" subtitle="Daily view across the selected range"><ChartContent loading={reportLoading} error={reportError} hasData={dailyData.length > 0} emptyTitle="No daily spending in this range"><ResponsiveContainer width="100%" height={210}><BarChart data={dailyData}><CartesianGrid stroke="#edf0ec" vertical={false}/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }}/><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a958d' }} tickFormatter={value => `₹${value}`}/><Tooltip content={<ChartTooltip currency={user.currency}/>} /><Bar name="Expenses" dataKey="expense" fill="#80a991" radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></ChartContent></Panel>
    <div className="data-footnote"><Shield size={14}/> Reports are calculated by the Zayd API from your confirmed account transactions.</div>
  </div>
}

function getRangeBounds(range, customStart, customEnd, timezone) {
  if (range === 'custom') return { start: customStart, end: customEnd }
  const now = new Date()
  const count = range === '1m' ? 1 : range === '3m' ? 3 : range === '6m' ? 6 : 12
  const start = new Date(now.getFullYear(), now.getMonth() - count + 1, 1)
  return { start: dateKey(start, timezone), end: dateKey(now, timezone) }
}

function SettingsPage({ user, onUserUpdated, setToast }) {
  const [name, setName] = useState(user.name)
  const [timezone, setTimezone] = useState(user.timezone || 'Asia/Kolkata')
  const [dailyReminder, setDailyReminder] = useState(Boolean(user.notification_preferences?.daily_reminder))
  const [budgetWarning, setBudgetWarning] = useState(Boolean(user.notification_preferences?.budget_warning))
  const [weeklySummary, setWeeklySummary] = useState(Boolean(user.notification_preferences?.weekly_summary))
  const [monthlySummary, setMonthlySummary] = useState(Boolean(user.notification_preferences?.monthly_summary))
  const [avatar, setAvatar] = useState(() => localStorage.getItem(`zayd.avatar.${user.id}`) || '')
  const [reminderTime, setReminderTime] = useState(() => localStorage.getItem(`zayd.reminder.${user.id}`) || '20:00')
  const [theme, setTheme] = useState(() => localStorage.getItem('zayd.theme') || 'light')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('zayd.theme', theme)
  }, [theme])
  const save = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const updated = await authApi.updateProfile({
        name, timezone, currency: 'INR',
        notification_preferences: { daily_reminder: dailyReminder, budget_warning: budgetWarning, weekly_summary: weeklySummary, monthly_summary: monthlySummary },
      })
      onUserUpdated(updated)
      localStorage.setItem(`zayd.reminder.${user.id}`, reminderTime)
      setToast('Settings saved to your account.')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not save settings.'))
    } finally { setBusy(false) }
  }
  const requestPasswordReset = async () => {
    try {
      const response = await authApi.forgotPassword({ email: user.email })
      setToast(response.message || 'If an account exists, password reset instructions have been generated.')
    } catch (requestError) { setToast(errorText(requestError, 'Could not request a password reset.'), 'error') }
  }
  const uploadAvatar = event => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      setToast('Choose an image smaller than 2 MB.', 'error')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      try {
        localStorage.setItem(`zayd.avatar.${user.id}`, reader.result)
        setAvatar(reader.result)
      } catch {
        setToast('Could not save this image on your device. Try a smaller file.', 'error')
      }
    }
    reader.onerror = () => setToast('Could not read this image.', 'error')
    reader.readAsDataURL(file)
  }

  return <div className="page-stack">
    <PageIntro eyebrow="YOUR ACCOUNT, YOUR WAY" title="Settings" description="Manage your profile, preferences, and the details behind your money picture."/>
    <form className="settings-layout" onSubmit={save}>
      <div className="settings-main">
        <Panel title="Profile" subtitle="The personal details connected to your account"><div className="profile-editor"><div className="avatar profile-avatar">{avatar ? <img src={avatar} alt="Your profile"/> : (name || 'Z').slice(0, 1).toUpperCase()}</div><div><strong>{name || 'Your profile'}</strong><span>{user.email}</span><label className="avatar-upload">Upload photo<input type="file" accept="image/*" onChange={uploadAvatar}/></label><small>Photo is saved on this device only.</small></div></div><div className="settings-fields"><label>Full name<input value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={80}/></label><label>Email address<input value={user.email} disabled/><span className="field-note">Email changes aren’t available from this screen.</span></label><label>Timezone<select value={timezone} onChange={event => setTimezone(event.target.value)}><option value="Asia/Kolkata">Asia/Kolkata (IST)</option><option value="Asia/Dubai">Asia/Dubai</option><option value="Europe/London">Europe/London</option><option value="America/New_York">America/New_York</option><option value="UTC">UTC</option></select></label><label>Default currency<input value="Indian Rupee (INR)" disabled/><span className="field-note">The current API supports INR as the account currency.</span></label></div></Panel>
        <Panel title="Appearance" subtitle="Choose how Zayd looks on this device"><div className="appearance-options"><button type="button" className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}><Sun size={18}/><span><strong>Light</strong><small>Clean and bright</small></span>{theme === 'light' && <Check size={16}/>}</button><button type="button" className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}><Moon size={18}/><span><strong>Dark</strong><small>Easy on the eyes</small></span>{theme === 'dark' && <Check size={16}/>}</button></div></Panel>
        <Panel title="Notifications" subtitle="Choose which updates matter to you"><div className="preference-list"><PreferenceToggle title="Daily reminder" description="A gentle nudge to log your day" checked={dailyReminder} onChange={setDailyReminder}/><PreferenceToggle title="Budget warnings" description="When a category limit is getting close" checked={budgetWarning} onChange={setBudgetWarning}/><PreferenceToggle title="Weekly summary" description="A short look at the week just ended" checked={weeklySummary} onChange={setWeeklySummary}/><PreferenceToggle title="Monthly summary" description="Your month in review" checked={monthlySummary} onChange={setMonthlySummary}/></div><div className="reminder-time"><Clock3 size={16}/><label>Reminder time<input type="time" value={reminderTime} onChange={event => setReminderTime(event.target.value)}/></label><small>Time preference is saved on this device.</small></div></Panel>
        <Panel title="Security" subtitle="Keep your account protected"><div className="security-row"><span className="metric-icon blue"><Shield size={17}/></span><div><strong>Password</strong><span>Request password reset instructions for {user.email}</span></div><button className="secondary-button small-button" type="button" onClick={requestPasswordReset}>Reset password</button></div></Panel>
        {error && <div className="error-message" role="alert">{error}</div>}
        <button className="primary-button save-settings" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}<ArrowRight size={16}/></button>
      </div>
      <aside className="settings-side"><div className="account-card"><span className="eyebrow">YOUR ACCOUNT</span><strong>{user.name}</strong><span>{user.email}</span><div className="account-detail"><span>Currency</span><b>INR · ₹</b></div><div className="account-detail"><span>Timezone</span><b>{user.timezone}</b></div><div className="account-detail"><span>Opening balance</span><b>{money(user.opening_balance_minor, user.currency)}</b></div></div><div className="settings-hint"><Bell size={16}/><p>Notification preferences are stored with your profile. Push notifications will require PWA support and device permission.</p></div></aside>
    </form>
  </div>
}

function PreferenceToggle({ title, description, checked, onChange }) {
  return <div className="preference-row"><div><strong>{title}</strong><span>{description}</span></div><button type="button" role="switch" aria-checked={checked} className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}><i/></button></div>
}

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(hasSession())
  useEffect(() => {
    if (!hasSession()) return
    authApi.me().then(setUser).catch(() => clearSession()).finally(() => setLoading(false))
  }, [])
  const logout = async () => {
    try { await authApi.logout() } finally { setUser(null) }
  }
  if (loading) return <div className="loading-screen"><span className="brand-mark"><WalletCards size={19}/></span>Loading your space…</div>
  return <Routes>
    <Route path="/login" element={user ? <Navigate to="/dashboard" replace/> : <AuthPage mode="login" onAuthenticated={setUser}/>}/>
    <Route path="/register" element={user ? <Navigate to="/dashboard" replace/> : <AuthPage mode="register" onAuthenticated={setUser}/>}/>
    <Route path="/*" element={user ? <AppShell user={user} onUserUpdated={setUser} onLogout={logout}/> : <Navigate to="/login" replace/>}/>
  </Routes>
}
