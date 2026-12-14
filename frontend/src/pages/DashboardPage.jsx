import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, ArrowLeftRight, ArrowRight, CalendarDays, Shield, Sparkles, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { dashboardApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { MetricCard } from '../components/common/MetricCard.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import { SkeletonRows } from '../components/common/Skeleton.jsx'
import { BudgetSnapshot, MonthPicker } from '../components/dashboard/BudgetSnapshot.jsx'
import { BalanceBreakdown } from '../components/dashboard/BalanceBreakdown.jsx'
import {
  CategorySplitChart, DailySpendingChart, IncomeVsExpenseChart, MonthlySpendingChart,
  WeeklySpendingChart, withChartColors,
} from '../components/dashboard/Charts.jsx'
import { TransactionList } from '../components/transactions/TransactionList.jsx'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'
import {
  greeting, money, monthLabel, shiftMonth, todayKey, weekdayLabel,
} from '../utils/format.js'

const toRupees = value => (Number(value) || 0) / 100

export default function DashboardPage() {
  const { user, currency, categories, dailySummary, loading, refreshKey, timezone, setModal, openTransfer } = useAppData()
  const [month, setMonth] = useState(() => todayKey(timezone).slice(0, 7))
  const overview = useAsync(signal => dashboardApi.overview(month, { signal }), [month, refreshKey])
  const data = overview.data
  const pending = loading || overview.loading
  const overviewError = overview.error ? errorText(overview.error, 'Could not load the dashboard overview.') : ''
  const monthTitle = monthLabel(month, timezone)

  const dailyRows = useMemo(() => asArray(data?.daily_spending).map(item => ({
    day: String(item.date || '').slice(-2).replace(/^0/, ''),
    expense: toRupees(item.expenses_minor),
  })), [data])
  const weeklyRows = useMemo(() => asArray(data?.weekly_spending).map(item => ({
    day: weekdayLabel(item.date, timezone),
    expense: toRupees(item.expenses_minor),
  })), [data, timezone])
  const monthlyRows = useMemo(() => asArray(data?.monthly_spending).map(item => ({
    month: String(item.month ?? ""),
    expense: toRupees(item.expenses_minor),
    income: toRupees(item.income_minor),
  })), [data])
  const categoryRows = useMemo(() => withChartColors(
    asArray(data?.category_breakdown).map(item => ({ name: item.name, value: toRupees(item.amount_minor) })),
  ), [data])

  const income = toRupees(data?.income_minor)
  const expenses = toRupees(data?.expenses_minor)
  const balance = dailySummary?.closing_balance_minor
  const recent = asArray(data?.recent_transactions)

  return <div className="page-stack">
    <PageIntro
      eyebrow="YOUR MONEY, AT A GLANCE"
      title={`Good ${greeting()}, ${String(user.name || 'there').split(' ')[0]}.`}
      description="A thoughtful view of what came in, what went out, and what’s next."
      actions={<MonthPicker
        month={monthTitle}
        onShift={delta => setMonth(current => shiftMonth(current, delta))}
        onAdd={() => setModal({ type: 'transaction', kind: 'expense' })}
      />}/>
    {overviewError && <RetryAlert message={overviewError} onRetry={overview.retry}/>}
    <div className="metric-grid overview-metrics">
      <MetricCard label="Income" value={money(data?.income_minor, currency)} note="This month" icon={TrendingUp} tone="green" loading={pending}/>
      <MetricCard label="Expenses" value={money(data?.expenses_minor, currency)} note="This month" icon={TrendingDown} tone="coral" loading={pending}/>
      <MetricCard label="Remaining balance" value={money(balance, currency)} note="Calculated from confirmed entries" icon={Wallet} tone="blue" loading={loading}/>
      <MetricCard label="Savings this month" value={money(data?.net_minor, currency)} note="Income less expenses" icon={Activity} tone="gold" loading={pending}/>
      <MetricCard label="Spending today" value={money(dailySummary?.expenses_minor, currency)} note="Excludes transfers" icon={CalendarDays} tone="blue" loading={loading}/>
    </div>
    <Panel
      title="Balance by payment method"
      subtitle="Cash, UPI and card money kept apart"
      className="balance-panel"
      action={<button className="secondary-button small-button" onClick={openTransfer}>
        <ArrowLeftRight size={14}/> Transfer money
      </button>}
    >
      {/* Without the overview there is nothing to add to the opening balance, so the cards wait
          for it instead of reporting every pocket as zero. */}
      <BalanceBreakdown breakdown={data?.balance_breakdown} currency={currency} loading={pending || !data}/>
    </Panel>
    <div className="dashboard-grid dashboard-grid-main">
      <Panel title="Daily spending" subtitle={`Expense trend in ${monthTitle}`} className="chart-panel">
        <DailySpendingChart rows={dailyRows} currency={currency} loading={pending} error={overviewError} onRetry={overview.retry}/>
      </Panel>
      <Panel title="Monthly budget" subtitle="Your saved monthly budget limits" action={<Link className="text-link" to="/budgets">Manage <ArrowRight size={14}/></Link>}>
        <BudgetSnapshot budget={data?.budget_overview} currency={currency}/>
      </Panel>
    </div>
    <div className="dashboard-grid">
      <Panel title="Weekly spending" subtitle="Daily expenses over the last 7 days" className="chart-panel">
        <WeeklySpendingChart rows={weeklyRows} currency={currency} loading={pending} error={overviewError} onRetry={overview.retry}/>
      </Panel>
      <Panel title="Monthly spending" subtitle="Last 6 months" className="chart-panel">
        <MonthlySpendingChart rows={monthlyRows} currency={currency} loading={pending} error={overviewError} onRetry={overview.retry}/>
      </Panel>
    </div>
    <div className="dashboard-grid">
      <Panel title="Category spending" subtitle={monthTitle}>
        <CategorySplitChart rows={categoryRows} currency={currency} loading={pending} error={overviewError} onRetry={overview.retry}/>
      </Panel>
      <Panel title="Income vs expenses" subtitle="This month">
        <IncomeVsExpenseChart income={income} expenses={expenses} currency={currency} loading={pending} error={overviewError} onRetry={overview.retry}/>
      </Panel>
    </div>
    <section className="insight-strip">
      <span className="insight-icon"><Sparkles size={18}/></span>
      <div><span className="eyebrow">A NOTE FROM ZAYD</span><p>{data?.insight || 'Add transactions to see a useful spending insight here.'}</p></div>
      <Link className="text-link" to="/assistant">Ask Zayd <ArrowRight size={14}/></Link>
    </section>
    <Panel title="Recent transactions" subtitle="Your latest activity" action={<Link className="text-link" to="/transactions">View all <ArrowRight size={14}/></Link>}>
      {loading ? <SkeletonRows count={4}/> : (
        <TransactionList
          items={recent}
          categories={categories}
          timezone={timezone}
          currency={currency}
          compact
          emptyTitle="No transactions yet"
          onDetails={item => setModal({ type: 'details', item })}
        />
      )}
    </Panel>
    <div className="data-footnote"><Shield size={14}/> Dashboard totals and budget progress are calculated from your account records.</div>
  </div>
}
