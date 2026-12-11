import { useNavigate, useParams } from 'react-router-dom'
import { financeApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { useAsync } from '../hooks/useAsync.js'
import { TransactionDetailsModal } from '../components/transactions/TransactionDetailsModal.jsx'
import { RetryAlert } from '../components/common/RetryAlert.jsx'
import { SkeletonBlock } from '../components/common/Skeleton.jsx'
import { errorText } from '../utils/errors.js'

export default function TransactionDetailPage() {
  const { transactionId } = useParams()
  const navigate = useNavigate()
  const { categories, currency, timezone, setModal, deleteTransaction } = useAppData()
  const request = useAsync(signal => financeApi.transaction(transactionId, { signal }), [transactionId])

  const close = () => navigate('/transactions')
  if (request.error) {
    return <RetryAlert
      message={errorText(request.error, 'Could not load this transaction.')}
      actionLabel="Back to transactions"
      onRetry={close}
    />
  }
  if (!request.data) return <SkeletonBlock height={260}/>
  const item = request.data
  return <TransactionDetailsModal
    item={item}
    categories={categories}
    timezone={timezone}
    currency={currency}
    onClose={close}
    onEdit={transaction => { setModal({ type: 'transaction', kind: transaction.type, transaction }); navigate('/transactions') }}
    onDelete={async transaction => { await deleteTransaction(transaction); navigate('/transactions') }}
  />
}
