import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend,
  Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { ChartState } from '../common/ChartState.jsx'
import { ChartTooltip, chartAmount } from '../common/ChartTooltip.jsx'
import { CHART_COLORS } from '../../constants/index.js'

const GRID = { stroke: '#edf0ec', vertical: false }
const AXIS = { tickLine: false, axisLine: false, tick: { fontSize: 10, fill: '#8a958d' } }
const RUPEE_AXIS = { ...AXIS, tickFormatter: value => `₹${value}` }

export function DailySpendingChart({ rows, currency, loading, error, onRetry }) {
  return <ChartState
    loading={loading} error={error} onRetry={onRetry}
    hasData={rows.length > 0} emptyTitle="No daily spending yet"
  >
    <ResponsiveContainer width="100%" height={230}>
      <AreaChart data={rows} margin={{ top: 12, right: 4, left: -22, bottom: 0 }}>
        <defs>
          <linearGradient id="dailyFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#36785a" stopOpacity={0.19}/>
            <stop offset="95%" stopColor="#36785a" stopOpacity={0}/>
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="day" {...AXIS} interval="preserveStartEnd"/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Area name="Expenses" dataKey="expense" stroke="#36785a" fill="url(#dailyFill)" strokeWidth={2} type="monotone" activeDot={{ r: 4 }}/>
      </AreaChart>
    </ResponsiveContainer>
  </ChartState>
}

export function WeeklySpendingChart({ rows, currency, loading, error, onRetry }) {
  return <ChartState
    loading={loading} error={error} onRetry={onRetry} height={205}
    hasData={rows.length > 0} emptyTitle="No weekly spending yet"
  >
    <ResponsiveContainer width="100%" height={205}>
      <BarChart data={rows} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="day" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Bar name="Expenses" dataKey="expense" fill="#80a991" radius={[5, 5, 0, 0]} maxBarSize={30}/>
      </BarChart>
    </ResponsiveContainer>
  </ChartState>
}

export function MonthlySpendingChart({ rows, currency, loading, error, onRetry }) {
  return <ChartState
    loading={loading} error={error} onRetry={onRetry} height={205}
    hasData={rows.length > 0} emptyTitle="No monthly spending yet"
  >
    <ResponsiveContainer width="100%" height={205}>
      <LineChart data={rows} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="month" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Line name="Expenses" dataKey="expense" stroke="#36785a" strokeWidth={2} dot={{ r: 3, fill: '#36785a' }} type="monotone"/>
      </LineChart>
    </ResponsiveContainer>
  </ChartState>
}

export function CategorySplitChart({ rows, currency, loading, error, onRetry }) {
  return <ChartState
    loading={loading} error={error} onRetry={onRetry} height={190}
    hasData={rows.length > 0} emptyTitle="No category data yet"
  >
    <div className="category-chart-wrap">
      <ResponsiveContainer width="48%" height={190}>
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={50} outerRadius={76} paddingAngle={3}>
            {rows.map(item => <Cell key={item.name} fill={item.color}/>)}
          </Pie>
          <Tooltip formatter={value => chartAmount(value, currency)}/>
        </PieChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        {rows.slice(0, 5).map(item => <div key={item.name}>
          <i style={{ background: item.color }}/>
          <span>{item.name}</span>
          <strong>{chartAmount(item.value, currency)}</strong>
        </div>)}
      </div>
    </div>
  </ChartState>
}

export function IncomeVsExpenseChart({ income, expenses, currency, loading, error, onRetry }) {
  return <ChartState
    loading={loading} error={error} onRetry={onRetry} height={190}
    hasData={income > 0 || expenses > 0} emptyTitle="No income or expenses yet"
  >
    <ResponsiveContainer width="100%" height={190}>
      <ComposedChart data={[{ name: 'This month', income, expense: expenses }]} margin={{ top: 12, right: 5, left: -22, bottom: 0 }}>
        <CartesianGrid {...GRID}/>
        <XAxis dataKey="name" {...AXIS}/>
        <YAxis {...RUPEE_AXIS}/>
        <Tooltip content={<ChartTooltip currency={currency}/>}/>
        <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }}/>
        <Bar name="Income" dataKey="income" fill="#73a88a" radius={[5, 5, 0, 0]} maxBarSize={45}/>
        <Bar name="Expenses" dataKey="expense" fill="#d78a73" radius={[5, 5, 0, 0]} maxBarSize={45}/>
      </ComposedChart>
    </ResponsiveContainer>
  </ChartState>
}

export function withChartColors(rows) {
  return rows.map((item, index) => ({ ...item, color: CHART_COLORS[index % CHART_COLORS.length] }))
}
