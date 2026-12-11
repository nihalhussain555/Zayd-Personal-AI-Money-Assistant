import { dateKey } from './format.js'

function escapeCell(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`
}

export function transactionsCsv(items, categories, timezone) {
  const header = ['Date', 'Description', 'Type', 'Category', 'Payment method', 'Amount', 'Status']
  const rows = items.map(item => [
    dateKey(item.transaction_date, timezone),
    item.description,
    item.type,
    categories.find(category => category.id === item.category_id)?.name || 'Other',
    item.payment_method,
    (Number(item.amount_minor) / 100).toFixed(2),
    item.status,
  ])
  return [header, ...rows].map(row => row.map(escapeCell).join(',')).join('\r\n')
}

export function downloadCsv(filename, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
