import { SkeletonRows } from '../common/Skeleton.jsx'
import { asArray } from '../../utils/data.js'
import { money } from '../../utils/format.js'

const count = value => Number(value) || 0

export function BalanceBreakdown({ breakdown, currency, loading = false }) {
  if (loading) return <SkeletonRows count={2}/>
  const methods = asArray(breakdown?.methods)
  const opening = count(breakdown?.opening_balance_minor)
  const flow = count(breakdown?.net_flow_minor)
  const total = count(breakdown?.total_minor)
  return <div className="balance-breakdown">
    <div className="balance-total">
      <span>Total balance</span>
      <strong>{money(total, currency)}</strong>
      <p>
        {money(opening, currency)} opening {flow < 0 ? 'less' : 'plus'} {money(Math.abs(flow), currency)}
        {' '}from confirmed transactions.
      </p>
    </div>
    {methods.length ? <div className="balance-methods">
      {methods.map(item => <div className="balance-method" key={item.payment_method}>
        <span className="balance-method-name">Balance in {item.payment_method}</span>
        <strong className={count(item.net_minor) < 0 ? 'negative' : ''}>{money(item.net_minor, currency)}</strong>
        <span className="balance-method-note">
          {count(item.transaction_count)} {count(item.transaction_count) === 1 ? 'entry' : 'entries'} ·
          {' '}in {money(item.income_minor, currency)} · out {money(item.expenses_minor, currency)}
        </span>
      </div>)}
    </div> : <p className="balance-empty">
      Record a transaction with a payment method and its share of your balance appears here.
    </p>}
  </div>
}
