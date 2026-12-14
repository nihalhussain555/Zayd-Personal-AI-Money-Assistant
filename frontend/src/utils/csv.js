import { dateKey } from './format.js'

function escapeCell(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`
}

export function transactionsCsv(items, categories, timezone) {
  const header = ['Date', 'Description', 'Type', 'Category', 'Payment method', 'Transferred to', 'Amount', 'Status']
  const rows = items.map(item => {
    // A transfer belongs to neither income nor spending, so it exports unsigned and category-less.
    const isTransfer = item.type === 'transfer'
    const amount = (Number(item.amount_minor) / 100).toFixed(2)
    return [
      dateKey(item.transaction_date, timezone),
      item.description,
      item.type,
      isTransfer ? '—' : categories.find(category => category.id === item.category_id)?.name || 'Other',
      item.payment_method,
      isTransfer ? item.to_payment_method || '—' : '',
      isTransfer || item.type === 'income' ? amount : `-${amount}`,
      item.status,
    ]
  })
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
