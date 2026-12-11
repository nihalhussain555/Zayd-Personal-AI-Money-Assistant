import { memo, useMemo } from 'react'
import { EmptyState } from '../common/EmptyState.jsx'
import { TransactionRow } from './TransactionRow.jsx'

export const TransactionList = memo(function TransactionList({
  items, categories, timezone, currency, compact = false,
  onEdit, onDelete, onDetails, emptyTitle, emptyText,
}) {
  const namesById = useMemo(() => new Map(categories.map(item => [item.id, item.name])), [categories])
  if (!items?.length) return <EmptyState title={emptyTitle} text={emptyText}/>
  return <div className={`transaction-list ${compact ? 'compact-list' : ''}`}>
    {items.map(item => <TransactionRow
      key={item.id}
      item={item}
      categoryName={namesById.get(item.category_id) || 'Category'}
      timezone={timezone}
      currency={currency}
      onEdit={onEdit}
      onDelete={onDelete}
      onDetails={onDetails}
    />)}
  </div>
})
