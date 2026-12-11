import { DEFAULT_CURRENCY, DEFAULT_TIMEZONE } from '../constants/index.js'

const formatterCache = new Map()
const MAX_CACHED_FORMATTERS = 64

export function safeTimeZone(timezone) {
  const candidate = typeof timezone === 'string' && timezone ? timezone : DEFAULT_TIMEZONE
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: candidate })
    return candidate
  } catch {
    return DEFAULT_TIMEZONE
  }
}

// Dashboard and analytics formats run once per transaction row, so instances are shared.
function cachedFormatter(locale, parts) {
  const timeZone = safeTimeZone(parts.timeZone)
  const key = `${locale}|${timeZone}|${JSON.stringify(parts)}`
  const existing = formatterCache.get(key)
  if (existing) return existing
  const created = new Intl.DateTimeFormat(locale, { ...parts, timeZone })
  if (formatterCache.size > MAX_CACHED_FORMATTERS) {
    formatterCache.delete(formatterCache.keys().next().value)
  }
  formatterCache.set(key, created)
  return created
}

export function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const parsed = new Date(value ?? NaN)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function atNoon(dayKey) {
  return toDate(`${dayKey}T12:00:00`)
}

export function dateKey(date, timezone) {
  const value = toDate(date) ?? new Date()
  const parts = cachedFormatter('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value)
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]))
  return `${values.year}-${values.month}-${values.day}`
}

export function localDateTimeInput(timezone, date = new Date()) {
  const value = toDate(date) ?? new Date()
  const parts = cachedFormatter('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(value)
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

export function amountInputValue(amountMinor) {
  const value = Number(amountMinor)
  return ((Number.isFinite(value) ? Math.round(value) : 0) / 100).toFixed(2)
}

export function amountMinor(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(number * 100) : 0
}

export function money(amountMinor, currency = DEFAULT_CURRENCY) {
  const raw = Number(amountMinor)
  const value = (Number.isFinite(raw) ? raw : 0) / 100
  const code = typeof currency === 'string' && currency ? currency : DEFAULT_CURRENCY
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(value)
  } catch {
    return `₹${value.toFixed(2)}`
  }
}

export function transactionDateLabel(date, timezone) {
  const value = toDate(date)
  if (!value) return '—'
  return cachedFormatter('en-IN', {
    timeZone: timezone, day: 'numeric', month: 'short', year: 'numeric',
  }).format(value)
}

export function timeLabel(date, timezone) {
  const value = toDate(date)
  if (!value) return ''
  return cachedFormatter('en-IN', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(value)
}

export function weekdayLabel(dayKey, timezone) {
  const value = atNoon(dayKey)
  if (!value) return '—'
  return cachedFormatter('en-IN', { timeZone: timezone, weekday: 'short' }).format(value)
}

export function longDateLabel(dayKey, timezone) {
  const value = atNoon(dayKey)
  if (!value) return '—'
  return cachedFormatter('en-IN', {
    timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(value)
}

export function shortDateLabel(dayKey, timezone) {
  const value = atNoon(dayKey)
  if (!value) return '—'
  return cachedFormatter('en-IN', {
    timeZone: timezone, day: 'numeric', month: 'short', year: 'numeric',
  }).format(value)
}

export function monthLabel(month, timezone) {
  const value = atNoon(`${month}-01`)
  if (!value) return '—'
  return cachedFormatter('en-IN', { timeZone: timezone, month: 'long', year: 'numeric' }).format(value)
}

export function todayKey(timezone) {
  return dateKey(new Date(), timezone)
}

export function shiftDay(dayKey, delta, timezone) {
  const value = atNoon(dayKey) ?? new Date()
  value.setDate(value.getDate() + delta)
  return dateKey(value, timezone)
}

export function shiftMonth(month, delta) {
  const [year, rawMonth] = String(month).split('-').map(Number)
  if (!year || !rawMonth) return month
  const next = new Date(year, rawMonth - 1 + delta, 1)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
}

export function topbarDateLabel(timezone) {
  return cachedFormatter('en-IN', { timeZone: timezone, day: 'numeric', month: 'short' }).format(new Date())
}

export function greeting(now = new Date()) {
  const hours = now.getHours()
  if (hours < 12) return 'morning'
  if (hours < 17) return 'afternoon'
  return 'evening'
}

export function getRangeBounds(range, customStart, customEnd, timezone) {
  if (range === 'custom') return { start: customStart || '', end: customEnd || '' }
  const now = new Date()
  const count = range === '1m' ? 1 : range === '3m' ? 3 : range === '6m' ? 6 : 12
  const start = new Date(now.getFullYear(), now.getMonth() - count + 1, 1)
  return { start: dateKey(start, timezone), end: dateKey(now, timezone) }
}

export function progressPercent(spent, total) {
  const numerator = Number(spent)
  const denominator = Number(total)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0
  return Math.round((numerator * 100) / denominator)
}

export function budgetState(percent) {
  if (percent >= 100) return 'over'
  if (percent >= 90) return 'warning'
  if (percent >= 75) return 'watch'
  return 'healthy'
}
