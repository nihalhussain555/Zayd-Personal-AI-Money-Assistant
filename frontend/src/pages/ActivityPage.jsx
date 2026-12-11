import { useMemo, useState } from 'react'
import {
  Activity, CalendarDays, ChevronLeft, ChevronRight, Plus, Shield, TrendingDown, TrendingUp, Wallet,
} from 'lucide-react'
import { fetchAllTransactions, financeApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { MetricCard } from '../components/common/MetricCard.jsx'
import { EmptyState } from '../components/common/EmptyState.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import { TransactionList } from '../components/transactions/TransactionList.jsx'
import { CHART_COLORS } from '../constants/index.js'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'
import { longDateLabel, money, shiftDay, todayKey } from '../utils/format.js'

export default function ActivityPage() {
  const { categories, currency, timezone, refreshKey, setModal, deleteTransaction } = useAppData()
  const [selectedDate, setSelectedDate] = useState(() => todayKey(timezone))

  const day = useAsync(async signal => {
    const [summary, ledger] = await Promise.all([
      financeApi.daily(selectedDate, { signal }),
      fetchAllTransactions({ start: selectedDate, end: selectedDate }, { signal }),
    ])
    return { summary, items: ledger.items }
  }, [selectedDate, refreshKey])

  const summary = day.data?.summary
  const items = useMemo(() => asArray(day.data?.items), [day.data])
  const dayError = day.error ? errorText(day.error, 'Could not load this day.') : ''

  const breakdown = useMemo(() => {
    const totals = new Map()
    const names = new Map(categories.map(item => [item.id, item.name]))
    items.filter(item => item.type === 'expense' && item.status === 'confirmed')
      .forEach(item => totals.set(item.category_id, (totals.get(item.category_id) || 0) + item.amount_minor))
    return [...totals.entries()]
      .map(([id, total]) => ({ name: names.get(id) || 'Other', total }))
      .sort((a, b) => b.total - a.total)
  }, [items, categories])
  const highest = useMemo(() => items
    .filter(item => item.type === 'expense' && item.status === 'confirmed')
    .sort((a, b) => b.amount_minor - a.amount_minor)[0], [items])
  const highestCategory = highest
    ? categories.find(item => item.id === highest.category_id)?.name || 'Other'
    : ''

  const openAdd = kind => setModal({ type: 'transaction', kind })

  return <div className="page-stack">
    <PageIntro
      eyebrow="ONE DAY AT A TIME"
      title="Daily activity"
      description="A clear, complete picture of what happened with your money."
      actions={<button className="primary-button compact-button" onClick={() => openAdd('expense')}><Plus size={16}/> Add transaction</button>}
    />
    <div className="date-nav">
      <button onClick={() => setSelectedDate(current => shiftDay(current, -1, timezone))} aria-label="Previous day"><ChevronLeft size={18}/></button>
      <label><CalendarDays size={16}/><input type="date" value={selectedDate} onChange={event => setSelectedDate(event.target.value)}/></label>
      <button onClick={() => setSelectedDate(current => shiftDay(current, 1, timezone))} aria-label="Next day"><ChevronRight size={18}/></button>
      <button className="today-button" onClick={() => setSelectedDate(todayKey(timezone))}>Today</button>
      <span className="date-readable">{longDateLabel(selectedDate, timezone)}</span>
    </div>
    {dayError && <RetryAlert message={dayError} onRetry={day.retry}/>}
    <div className="metric-grid activity-metrics">
      <MetricCard label="Income" value={money(summary?.income_minor, currency)} note="Confirmed today" icon={TrendingUp} tone="green" loading={day.loading}/>
      <MetricCard label="Expenses" value={money(summary?.expenses_minor, currency)} note="Confirmed today" icon={TrendingDown} tone="coral" loading={day.loading}/>
      <MetricCard label="Net cash flow" value={money(summary?.net_minor, currency)} note="Income minus expenses" icon={Activity} tone="blue" loading={day.loading}/>
      <MetricCard label="Closing balance" value={money(summary?.closing_balance_minor, currency)} note="Calculated from confirmed entries" icon={Wallet} tone="gold" loading={day.loading}/>
    </div>
    <div className="dashboard-grid activity-grid">
      <Panel title="Transactions" subtitle={`${items.length} entries on this date`} action={<div className="button-pair">
        <button className="secondary-button small-button" onClick={() => openAdd('income')}><Plus size={14}/> Income</button>
        <button className="primary-button compact-button" onClick={() => openAdd('expense')}><Plus size={14}/> Expense</button>
      </div>}>
        <TransactionList
          items={items}
          categories={categories}
          timezone={timezone}
          currency={currency}
          onEdit={item => setModal({ type: 'transaction', kind: item.type, transaction: item })}
          onDelete={deleteTransaction}
          onDetails={item => setModal({ type: 'details', item })}
          emptyTitle="Nothing logged on this date"
          emptyText="Pick another day or add your first entry for it."
        />
      </Panel>
      <div className="side-panels">
        <Panel title="Category breakdown" subtitle="Expenses for this day">
          {breakdown.length ? <div className="breakdown-list">
            {breakdown.map((item, index) => <div className="breakdown-row" key={item.name}>
              <span className="breakdown-dot" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}/>
              <span>{item.name}</span>
              <strong>{money(item.total, currency)}</strong>
            </div>)}
          </div> : <EmptyState title="No expenses for this date"/>}
        </Panel>
        <Panel title="Highest expense" subtitle="Largest confirmed expense">
          {highest ? <div className="highest-expense">
            <span className="metric-icon coral"><TrendingDown size={18}/></span>
            <div><strong>{highest.description}</strong><span>{highestCategory}</span></div>
            <b>{money(highest.amount_minor, currency)}</b>
          </div> : <EmptyState icon={TrendingDown} title="No expenses to compare"/>}
        </Panel>
      </div>
    </div>
    <div className="data-footnote"><Shield size={14}/> Closing balance is calculated from your configured opening balance and confirmed transactions, not your bank balance.</div>
  </div>
}
