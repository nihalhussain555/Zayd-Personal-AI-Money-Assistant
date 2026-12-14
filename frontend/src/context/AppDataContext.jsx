import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { fetchAllTransactions, financeApi } from '../services/api.js'
import { queueTransaction } from '../services/offline.js'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'
import { dateKey, safeTimeZone } from '../utils/format.js'

const AppDataContext = createContext(null)

export function AppDataProvider({ user, onUserUpdated, onLogout, children }) {
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])
  const [dailySummary, setDailySummary] = useState(null)
  const [balances, setBalances] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [truncated, setTruncated] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState(null)
  const [modal, setModal] = useState(null)

  const timezone = safeTimeZone(user.timezone)
  const today = useMemo(() => dateKey(new Date(), timezone), [timezone])

  const reload = useCallback(async () => {
    const controller = new AbortController()
    setLoadError('')
    setLoading(true)
    try {
      const [categoryList, ledger, summary, pockets] = await Promise.all([
        financeApi.categories(undefined, { signal: controller.signal }),
        fetchAllTransactions({}, { signal: controller.signal }),
        financeApi.daily(today, { signal: controller.signal }),
        // A backend older than this endpoint must not blank out the rest of the app.
        financeApi.balances({ signal: controller.signal }).catch(() => null),
      ])
      setCategories(asArray(categoryList))
      setTransactions(ledger.items)
      setTruncated(Boolean(ledger.truncated))
      setDailySummary(summary)
      setBalances(pockets)
      setRefreshKey(current => current + 1)
    } catch (error) {
      if (error?.code === 'ERR_CANCELED') return
      setLoadError(errorText(error, 'Could not load your financial data.'))
    } finally {
      setLoading(false)
    }
  }, [today])

  useEffect(() => { reload() }, [reload])

  useEffect(() => {
    if (!toast) return undefined
    const timeout = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const showToast = useCallback((message, type = 'success') => setToast({ message, type }), [])

  const saveTransaction = useCallback(async (payload, id) => {
    if (id) {
      await financeApi.updateTransaction(id, payload)
    } else {
      const draft = { ...payload, idempotency_key: crypto.randomUUID() }
      try {
        await financeApi.createTransaction(draft)
      } catch (error) {
        if (error?.response) throw error
        queueTransaction(draft)
        setModal(null)
        setToast({ message: 'No connection. The entry is kept on this device and will sync by itself.', type: 'warning' })
        return { queued: true }
      }
    }
    await reload()
    setModal(null)
    setToast({ message: id ? 'Transaction updated.' : 'Transaction saved.', type: 'success' })
    return { queued: false }
  }, [reload])

  const deleteTransaction = useCallback(async item => {
    if (!window.confirm(`Delete “${item.description}”? This cannot be undone.`)) return false
    try {
      await financeApi.deleteTransaction(item.id)
      await reload()
      setModal(null)
      setToast({ message: 'Transaction deleted.', type: 'success' })
      return true
    } catch (error) {
      setToast({ message: errorText(error, 'Could not delete the transaction.'), type: 'error' })
      return false
    }
  }, [reload])

  // Server-calculated, so a pocket can never drift from what the dashboard shows.
  const availableIn = useCallback(method => {
    const rows = asArray(balances?.methods).concat(asArray(balances?.wallets))
    return Number(rows.find(item => item.payment_method === method)?.balance_minor) || 0
  }, [balances])

  // Transfers are transactions too, but they edit in their own form.
  const editTransaction = useCallback(item => setModal(
    item?.type === 'transfer'
      ? { type: 'transfer', transaction: item }
      : { type: 'transaction', kind: item.type, transaction: item },
  ), [])
  const openTransfer = useCallback(() => setModal({ type: 'transfer' }), [])

  const value = useMemo(() => ({
    user,
    timezone,
    currency: user.currency || 'INR',
    today,
    categories,
    transactions,
    dailySummary,
    balances,
    availableIn,
    loading,
    loadError,
    truncated,
    refreshKey,
    reload,
    toast,
    setToast: showToast,
    dismissToast: () => setToast(null),
    modal,
    setModal,
    saveTransaction,
    deleteTransaction,
    editTransaction,
    openTransfer,
    onUserUpdated,
    onLogout,
    categoryName: id => categories.find(item => item.id === id)?.name || 'Other',
    categoryById: id => categories.find(item => item.id === id),
  }), [
    user, timezone, today, categories, transactions, dailySummary, balances, availableIn, loading, loadError,
    truncated, refreshKey, reload, toast, showToast, modal, saveTransaction, deleteTransaction, editTransaction,
    openTransfer, onUserUpdated, onLogout,
  ])

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
}

export function useAppData() {
  const context = useContext(AppDataContext)
  if (!context) throw new Error('useAppData must be used inside AppDataProvider')
  return context
}
