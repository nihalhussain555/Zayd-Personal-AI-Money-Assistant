import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, RotateCcw, Search, Shield } from 'lucide-react'
import { fetchAllTransactions } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { useDebouncedValue } from '../hooks/useDebouncedValue.js'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import { SkeletonRows } from '../components/common/Skeleton.jsx'
import { TransactionList } from '../components/transactions/TransactionList.jsx'
import { PAYMENT_METHODS } from '../constants/index.js'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'

const PAGE_SIZE = 10

export default function TransactionsPage() {
  const { transactions, categories, currency, timezone, loading, refreshKey, truncated, setModal, editTransaction, deleteTransaction } = useAppData()
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('')
  const [category, setCategory] = useState('')
  const [payment, setPayment] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search, 250)

  const filtersActive = Boolean(kind || category || payment || start || end)
  const params = useMemo(() => ({
    ...(kind ? { kind } : {}),
    ...(category ? { category_id: category } : {}),
    ...(payment ? { payment_method: payment } : {}),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
  }), [kind, category, payment, start, end])
  const server = useAsync(
    signal => fetchAllTransactions(params, { signal }),
    [params, refreshKey],
    { enabled: filtersActive },
  )
  const fetchError = server.error ? errorText(server.error, 'Could not load transactions.') : ''
  const source = filtersActive ? asArray(server.data?.items) : transactions
  const busy = filtersActive && server.loading

  const filtered = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase()
    const names = new Map(categories.map(item => [item.id, item.name]))
    const result = query
      ? source.filter(item => item.description?.toLowerCase().includes(query)
        || (names.get(item.category_id) || '').toLowerCase().includes(query))
      : [...source]
    result.sort((a, b) => {
      if (sort === 'amount-high') return b.amount_minor - a.amount_minor
      if (sort === 'amount-low') return a.amount_minor - b.amount_minor
      const left = new Date(a.transaction_date).getTime()
      const right = new Date(b.transaction_date).getTime()
      return sort === 'oldest' ? left - right : right - left
    })
    return result
  }, [source, debouncedSearch, categories, sort])

  useEffect(() => { setPage(1) }, [debouncedSearch, sort, source])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentItems = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  )
  const categoryOptions = categories.filter(item => !kind || item.type === kind)

  const resetFilters = () => {
    setKind(''); setCategory(''); setPayment(''); setStart(''); setEnd('')
  }
  // Transfers carry no category, so a leftover selection would filter them all out.
  const changeKind = value => {
    setKind(value)
    if (value === 'transfer') setCategory('')
  }

  return <div className="page-stack">
    <PageIntro
      eyebrow="EVERY ENTRY, IN ONE PLACE"
      title="Transactions"
      description="Search, filter, and keep your daily money record up to date."
      actions={<button className="primary-button compact-button" onClick={() => setModal({ type: 'transaction', kind: 'expense' })}><Plus size={16}/> Add transaction</button>}
    />
    <Panel title="Your transactions" subtitle={`${filtered.length} matching entries`}>
      <form className="filter-toolbar" onSubmit={event => event.preventDefault()}>
        <label className="search-field">
          <Search size={16}/>
          <input placeholder="Search descriptions or categories" value={search} onChange={event => setSearch(event.target.value)}/>
        </label>
        <select aria-label="Transaction type" value={kind} onChange={event => changeKind(event.target.value)}>
          <option value="">All types</option><option value="expense">Expenses</option><option value="income">Income</option>
          <option value="transfer">Transfers</option>
        </select>
        <select aria-label="Category" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {categoryOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select aria-label="Payment method" value={payment} onChange={event => setPayment(event.target.value)}>
          <option value="">All methods</option>
          {PAYMENT_METHODS.map(item => <option key={item}>{item}</option>)}
        </select>
        <div className="date-filter">
          <input aria-label="Start date" type="date" value={start} onChange={event => setStart(event.target.value)}/>
          <span>to</span>
          <input aria-label="End date" type="date" value={end} onChange={event => setEnd(event.target.value)}/>
        </div>
        <select aria-label="Sort transactions" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
          <option value="amount-high">Highest amount</option><option value="amount-low">Lowest amount</option>
        </select>
        {filtersActive && <button className="secondary-button small-button" type="button" onClick={resetFilters}>
          <RotateCcw size={14}/> Clear filters
        </button>}
      </form>
      {fetchError && <RetryAlert message={fetchError} onRetry={server.retry}/>}
      {busy || (loading && !source.length)
        ? <SkeletonRows count={6}/>
        : <TransactionList
          items={currentItems}
          categories={categories}
          timezone={timezone}
          currency={currency}
          onEdit={editTransaction}
          onDelete={deleteTransaction}
          onDetails={item => setModal({ type: 'details', item })}
          emptyTitle="No matching transactions"
          emptyText="Adjust the filters or add an entry to see it here."
        />}
      {filtered.length > PAGE_SIZE && <div className="pagination">
        <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
        <div>
          <button disabled={page === 1} onClick={() => setPage(current => current - 1)} aria-label="Previous page"><ChevronLeft size={16}/></button>
          <span>{page} / {pageCount}</span>
          <button disabled={page === pageCount} onClick={() => setPage(current => current + 1)} aria-label="Next page"><ChevronRight size={16}/></button>
        </div>
      </div>}
      {truncated && <div className="inline-hint">Showing the most recent 1,000 entries. Filter by date to reach older records.</div>}
    </Panel>
    <div className="data-footnote"><Shield size={14}/> Transaction search and filters use your real account data. Only the current filtered result set is searched.</div>
  </div>
}
