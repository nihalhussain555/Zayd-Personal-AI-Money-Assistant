import { useMemo, useState } from 'react'
import { Activity, Download, FileText, Shield, Target, TrendingDown, TrendingUp } from 'lucide-react'
import { analyticsApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { MetricCard } from '../components/common/MetricCard.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import {
  CategoryPie, ComparisonMonths, DailySpendingBars, HighestSpendingDays,
  IncomeExpenseBars, MonthlyAreaChart, SavingsTrendChart, YearlySpendingChart,
} from '../components/analytics/AnalyticsCharts.jsx'
import { withChartColors } from '../components/dashboard/Charts.jsx'
import { downloadCsv, transactionsCsv } from '../utils/csv.js'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'
import { dateKey, getRangeBounds, money, shortDateLabel } from '../utils/format.js'

export default function AnalyticsPage() {
  const { transactions, categories, currency, timezone, refreshKey } = useAppData()
  const [range, setRange] = useState('6m')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const bounds = useMemo(() => getRangeBounds(range, start, end, timezone), [range, start, end, timezone])
  const report = useAsync(signal => analyticsApi.summary(
    { start: bounds.start || undefined, end: bounds.end || undefined },
    { signal },
  ), [bounds.start, bounds.end, refreshKey])
  const data = report.data
  const reportError = report.error ? errorText(report.error, 'Could not load analytics.') : ''

  const scoped = useMemo(() => transactions.filter(item => {
    const key = dateKey(item.transaction_date, timezone)
    return (!bounds.start || key >= bounds.start) && (!bounds.end || key <= bounds.end)
  }), [transactions, bounds, timezone])

  const monthlyRows = useMemo(() => asArray(data?.monthly).map(item => ({
    month: String(item.month ?? ""),
    income: (item.income_minor || 0) / 100,
    expense: (item.expenses_minor || 0) / 100,
    net: (item.income_minor - item.expenses_minor) / 100,
  })), [data])
  const yearlyRows = useMemo(() => asArray(data?.yearly).map(item => ({
    year: String(item.year ?? ""),
    expense: (item.expenses_minor || 0) / 100,
  })), [data])
  const dailyRows = useMemo(() => asArray(data?.daily).map(item => ({
    day: String(item.date ?? ""),
    expense: (item.expenses_minor || 0) / 100,
  })), [data])
  const categoryRows = useMemo(() => withChartColors(
    asArray(data?.category_breakdown).map(item => ({ name: item.name, value: (item.amount_minor || 0) / 100 })),
  ), [data])
  const highestDays = useMemo(() => asArray(data?.highest_spending_days)
    .map(item => ({ date: item.date, value: item.amount_minor })).slice(0, 5), [data])

  const exportCsv = () => {
    downloadCsv(
      `zayd-transactions-${bounds.start || 'all'}-${bounds.end || 'today'}.csv`,
      transactionsCsv(scoped, categories, timezone),
    )
  }

  return <div className="page-stack">
    <PageIntro
      eyebrow="SEE THE BIGGER PICTURE"
      title="Analytics & reports"
      description="Explore how your money moves and spot the patterns worth noticing."
      actions={<div className="button-pair">
        <button className="secondary-button small-button" onClick={exportCsv} disabled={!scoped.length}><Download size={15}/> Export CSV</button>
        <button className="secondary-button small-button" onClick={() => window.print()}><FileText size={15}/> Save as PDF</button>
      </div>}
    />
    <Panel title="Report range" subtitle="Use your confirmed account transactions">
      <div className="report-filters">
        <select value={range} onChange={event => setRange(event.target.value)}>
          <option value="1m">This month</option>
          <option value="3m">Last 3 months</option>
          <option value="6m">Last 6 months</option>
          <option value="12m">Last 12 months</option>
          <option value="custom">Custom range</option>
        </select>
        {range === 'custom' && <>
          <label>From<input type="date" value={start} onChange={event => setStart(event.target.value)}/></label>
          <label>To<input type="date" value={end} onChange={event => setEnd(event.target.value)}/></label>
        </>}
        <span>{report.loading ? 'Updating…' : `${data?.transaction_count || 0} transactions included`}</span>
      </div>
    </Panel>
    {reportError && <RetryAlert message={reportError} onRetry={report.retry}/>}
    <div className="metric-grid analytics-metrics">
      <MetricCard label="Income" value={money(data?.income_minor, currency)} note="Selected period" icon={TrendingUp} tone="green" loading={report.loading}/>
      <MetricCard label="Expenses" value={money(data?.expenses_minor, currency)} note="Selected period" icon={TrendingDown} tone="coral" loading={report.loading}/>
      <MetricCard label="Net cash flow" value={money(data?.net_minor, currency)} note="Selected period" icon={Activity} tone="blue" loading={report.loading}/>
      <MetricCard label="Savings rate" value={`${data?.savings_rate_percent || 0}%`} note="Net income ÷ income" icon={Target} tone="gold" loading={report.loading}/>
    </div>
    <div className="dashboard-grid">
      <Panel title="Monthly spending" subtitle="Expense totals in the selected range" className="chart-panel">
        <MonthlyAreaChart rows={monthlyRows} currency={currency} loading={report.loading} error={reportError} onRetry={report.retry}/>
      </Panel>
      <Panel title="Income vs expenses" subtitle="Selected period">
        <IncomeExpenseBars rows={monthlyRows} currency={currency} loading={report.loading} error={reportError} onRetry={report.retry}/>
      </Panel>
    </div>
    <div className="dashboard-grid">
      <Panel title="Category breakdown" subtitle="Expense categories in range">
        <CategoryPie rows={categoryRows} currency={currency} loading={report.loading} error={reportError} onRetry={report.retry}/>
      </Panel>
      <Panel title="Highest spending days" subtitle="Days with the largest expense total">
        <HighestSpendingDays
          rows={highestDays}
          currency={currency}
          dayLabel={value => shortDateLabel(value, timezone)}
          loading={report.loading}
          error={reportError}
          onRetry={report.retry}
        />
      </Panel>
    </div>
    <Panel title="Month-to-month comparison" subtitle="Income and expenses for the last two months in range">
      <ComparisonMonths rows={monthlyRows.slice(-2)} currency={currency}/>
    </Panel>
    <div className="dashboard-grid">
      <Panel title="Yearly spending" subtitle="Expense totals by calendar year">
        <YearlySpendingChart rows={yearlyRows} currency={currency} loading={report.loading} error={reportError} onRetry={report.retry}/>
      </Panel>
      <Panel title="Savings trend" subtitle="Income less expenses by month">
        <SavingsTrendChart rows={monthlyRows} currency={currency} loading={report.loading} error={reportError} onRetry={report.retry}/>
      </Panel>
    </div>
    <Panel title="Daily spending" subtitle="Daily view across the selected range">
      <DailySpendingBars rows={dailyRows} currency={currency} loading={report.loading} error={reportError} onRetry={report.retry}/>
    </Panel>
    <div className="data-footnote"><Shield size={14}/> Reports are calculated by the Zayd API from your confirmed account transactions.</div>
  </div>
}
