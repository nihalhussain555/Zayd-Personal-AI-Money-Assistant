import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { ChartState } from '../common/ChartState.jsx'
import { ChartTooltip, chartAmount } from '../common/ChartTooltip.jsx'
import { EmptyState } from '../common/EmptyState.jsx'
import { money } from '../../utils/format.js'

const GRID = { stroke: '#edf0ec', vertical: false }
const AXIS = { tickLine: false, axisLine: false, tick: { fontSize: 10, fill: '#8a958d' } }
const RUPEE_AXIS = { ...AXIS, tickFormatter: value => `₹${value}` }

export function MonthlyAreaChart({ rows, currency, loading, error, onRetry }) {
  return <ChartState loading={loading} error={error} onRetry={onRetry} hasData={rows.length > 0} emptyTitle="No monthly spending in this range">
    <ResponsiveContainer width="100%" height={235}>
      <AreaChart data={rows}>
        <defs>
          <linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#36785a" stopOpacity={0.2}/>
            <stop offset="100%" stopColor="#36785a" stopOpacity={0}/>
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="month" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Area name="Expenses" dataKey="expense" stroke="#36785a" fill="url(#analyticsFill)" strokeWidth={2} type="monotone"/>
      </AreaChart>
    </ResponsiveContainer>
  </ChartState>
}

export function IncomeExpenseBars({ rows, currency, loading, error, onRetry }) {
  return <ChartState loading={loading} error={error} onRetry={onRetry} hasData={rows.length > 0} emptyTitle="No income or expenses in this range">
    <ResponsiveContainer width="100%" height={235}>
      <BarChart data={rows}>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="month" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }}/>
        <Bar dataKey="income" name="Income" fill="#76a78a" radius={[4, 4, 0, 0]}/>
        <Bar dataKey="expense" name="Expenses" fill="#d88c75" radius={[4, 4, 0, 0]}/>
      </BarChart>
    </ResponsiveContainer>
  </ChartState>
}

export function CategoryPie({ rows, currency, loading, error, onRetry }) {
  return <ChartState loading={loading} error={error} onRetry={onRetry} hasData={rows.length > 0} emptyTitle="No category data in this range">
    <div className="category-chart-wrap">
      <ResponsiveContainer width="45%" height={210}>
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={3}>
            {rows.map(item => <Cell key={item.name} fill={item.color}/>)}
          </Pie>
          <Tooltip formatter={value => chartAmount(value, currency)}/>
        </PieChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        {rows.slice(0, 6).map(item => <div key={item.name}>
          <i style={{ background: item.color }}/>
          <span>{item.name}</span>
          <strong>{chartAmount(item.value, currency)}</strong>
        </div>)}
      </div>
    </div>
  </ChartState>
}

export function YearlySpendingChart({ rows, currency, loading, error, onRetry }) {
  return <ChartState loading={loading} error={error} onRetry={onRetry} height={220} hasData={rows.length > 0} emptyTitle="No yearly spending yet">
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={rows}>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="year" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Bar dataKey="expense" name="Expenses" fill="#80a991" radius={[4, 4, 0, 0]}/>
      </BarChart>
    </ResponsiveContainer>
  </ChartState>
}

export function SavingsTrendChart({ rows, currency, loading, error, onRetry }) {
  return <ChartState loading={loading} error={error} onRetry={onRetry} height={220} hasData={rows.length > 0} emptyTitle="No savings trend yet">
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={rows}>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="month" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Line dataKey="net" name="Net cash flow" stroke="#6688a1" strokeWidth={2} dot={{ r: 3 }}/>
      </LineChart>
    </ResponsiveContainer>
  </ChartState>
}

export function DailySpendingBars({ rows, currency, loading, error, onRetry }) {
  return <ChartState loading={loading} error={error} onRetry={onRetry} height={210} hasData={rows.length > 0} emptyTitle="No daily spending in this range">
    <ResponsiveContainer width="100%" height={210}>
      <BarChart data={rows}>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="day" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Bar name="Expenses" dataKey="expense" fill="#80a991" radius={[4, 4, 0, 0]}/>
      </BarChart>
    </ResponsiveContainer>
  </ChartState>
}

export function ComparisonMonths({ rows, currency }) {
  if (!rows.length) return <EmptyState title="Not enough monthly data to compare"/>
  return <div className="comparison-grid">
    {rows.map(item => <div className="comparison-month" key={item.month}>
      <strong>{item.month}</strong>
      <div><span>Income</span><b className="comparison-income">{money(Math.round(item.income * 100), currency)}</b></div>
      <div><span>Expenses</span><b>{money(Math.round(item.expense * 100), currency)}</b></div>
      <div><span>Net</span><b>{money(Math.round((item.income - item.expense) * 100), currency)}</b></div>
    </div>)}
  </div>
}

export function HighestSpendingDays({ rows, currency, dayLabel, loading, error, onRetry }) {
  return <ChartState loading={loading} error={error} onRetry={onRetry} height={150} hasData={rows.length > 0} emptyTitle="No spending days yet">
    <div className="breakdown-list">
    {rows.map((item, index) => <div className="breakdown-row" key={item.date}>
      <span className="rank-number">{index + 1}</span>
      <span>{dayLabel(item.date)}</span>
      <strong>{money(item.value, currency)}</strong>
    </div>)}
    </div>
  </ChartState>
}
