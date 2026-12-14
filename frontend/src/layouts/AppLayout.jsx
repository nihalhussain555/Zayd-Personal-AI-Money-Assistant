import { useCallback, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAppData } from '../context/AppDataContext.jsx'
import { useConnectionState } from '../hooks/useConnectionState.js'
import { MobileNav } from '../components/layout/MobileNav.jsx'
import { Sidebar } from '../components/layout/Sidebar.jsx'
import { Topbar } from '../components/layout/Topbar.jsx'
import { Toast } from '../components/common/Toast.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import { AddChoiceModal } from '../components/forms/AddChoiceModal.jsx'
import { TransactionModal } from '../components/forms/TransactionModal.jsx'
import { TransferModal } from '../components/forms/TransferModal.jsx'
import { TransactionDetailsModal } from '../components/transactions/TransactionDetailsModal.jsx'
import { AppRoutes } from '../routes/AppRoutes.jsx'
import { PAGE_META } from '../constants/index.js'

const resolvePage = pathname => {
  if (pathname.startsWith('/transactions/')) return '/transactions'
  return PAGE_META[pathname] ? pathname : '/dashboard'
}

export function AppLayout() {
  const location = useLocation()
  const {
    user, timezone, currency, categories, modal, setModal, toast, setToast, dismissToast,
    loadError, reload, balances, availableIn, saveTransaction, deleteTransaction, editTransaction, onLogout,
  } = useAppData()
  const navigate = useNavigate()
  const connection = useConnectionState(useCallback(count => {
    reload()
    setToast(`${count} offline draft${count === 1 ? '' : 's'} synced to your account.`, 'success')
  }, [reload, setToast]))
  const [mobileMenu, setMobileMenu] = useState(false)
  const [addSelector, setAddSelector] = useState(false)
  const page = resolvePage(location.pathname)
  const [pageTitle, PageIcon] = PAGE_META[page]

  const openAdd = kind => {
    setAddSelector(false)
    setModal(kind === 'transfer' ? { type: 'transfer' } : { type: 'transaction', kind })
  }
  const signOut = async () => {
    try {
      await onLogout()
    } finally {
      navigate('/login')
    }
  }

  return <div className="app-shell min-h-screen bg-surface font-sans">
    <Sidebar user={user} activePath={page} open={mobileMenu}/>
    {mobileMenu && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)}/>}
    <main className="main-area">
      <Topbar
        user={user}
        pageTitle={pageTitle}
        PageIcon={PageIcon}
        connection={connection}
        onToggleMenu={() => setMobileMenu(current => !current)}
        onOpenSettings={() => navigate('/settings')}
        onSignOut={signOut}
      />
      <div className="page-content">
        {loadError && <RetryAlert message={loadError} onRetry={reload}/>}
        <AppRoutes/>
      </div>
    </main>
    <MobileNav onAdd={() => setAddSelector(true)} activePath={page}/>
    <Toast toast={toast} onDismiss={dismissToast}/>
    {addSelector && <AddChoiceModal onClose={() => setAddSelector(false)} onChoose={openAdd}/>}
    {modal?.type === 'transaction' && <TransactionModal
      key={modal.transaction?.id || modal.kind}
      kind={modal.kind}
      transaction={modal.transaction}
      categories={categories}
      timezone={timezone}
      currency={currency}
      availableIn={availableIn}
      onClose={() => setModal(null)}
      onSave={saveTransaction}
    />}
    {modal?.type === 'transfer' && <TransferModal
      key={modal.transaction?.id || 'new-transfer'}
      transaction={modal.transaction}
      timezone={timezone}
      currency={currency}
      balances={balances}
      onClose={() => setModal(null)}
      onSave={saveTransaction}
    />}
    {modal?.type === 'details' && <TransactionDetailsModal
      item={modal.item}
      categories={categories}
      timezone={timezone}
      currency={currency}
      onClose={() => setModal(null)}
      onEdit={editTransaction}
      onDelete={deleteTransaction}
    />}
  </div>
}

