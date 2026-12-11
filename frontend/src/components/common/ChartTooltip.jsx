import { money } from '../../utils/format.js'

// Chart rows are built in rupees so axis scaling stays linear; money() expects paise.
const toMinor = value => Math.round(Number(value) * 100)

export function ChartTooltip({ active, payload, label, currency = 'INR' }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip">
    <strong>{label}</strong>
    {payload.map(item => <span key={item.dataKey} style={{ color: item.color }}><i/>{item.name}: {money(toMinor(item.value), currency)}</span>)}
  </div>
}

export function chartAmount(value, currency) {
  return money(toMinor(value), currency)
}
