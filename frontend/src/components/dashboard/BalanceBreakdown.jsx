import { Banknote, Smartphone, Wallet } from 'lucide-react'
import { SkeletonRows } from '../common/Skeleton.jsx'
import { asArray } from '../../utils/data.js'
import { money } from '../../utils/format.js'

const count = value => Number(value) || 0
// The tracker is built around these two pockets, so each gets its own card and icon.
const POCKET_ICONS = { UPI: Smartphone, Cash: Banknote }

// Only one side of a transfer touches a given pocket, so naming the empty side is noise.
const transferNote = (entry, currency) => {
  const into = count(entry?.transfer_in_minor)
  const out = count(entry?.transfer_out_minor)
  if (into && out) return `${money(into, currency)} in · ${money(out, currency)} out transferred`
  return `${money(into || out, currency)} transferred ${into ? 'in' : 'out'}`
}

function PocketCard({ method, entry, currency }) {
  const Icon = POCKET_ICONS[method] || Wallet
  const balance = count(entry?.balance_minor)
  const transferred = count(entry?.transfer_in_minor) + count(entry?.transfer_out_minor)
  return <article className={`pocket-card${balance < 0 ? ' overdue' : ''}`}>
    <span className="pocket-label"><Icon size={15}/>{method} remaining</span>
    <strong>{money(balance, currency)}</strong>
    {balance < 0
      ? <p className="pocket-overdue">Over by {money(Math.abs(balance), currency)}</p>
      : <p>{transferred
        ? transferNote(entry, currency)
        : `${count(entry?.transaction_count)} ${count(entry?.transaction_count) === 1 ? 'entry' : 'entries'}`}</p>}
  </article>
}

export function BalanceBreakdown({ breakdown, currency, loading = false }) {
  if (loading) return <SkeletonRows count={2}/>
  const methods = asArray(breakdown?.methods).filter(item => count(item.balance_minor) || count(item.transaction_count))
  const wallets = asArray(breakdown?.wallets)
  const pockets = new Set(wallets.map(item => item.payment_method))
  const others = methods.filter(item => !pockets.has(item.payment_method))
  const opening = count(breakdown?.opening_balance_minor)
  const flow = count(breakdown?.net_flow_minor)
  const total = count(breakdown?.total_minor)
  const unassigned = count(breakdown?.opening_unallocated_minor)
  return <div className="balance-breakdown">
    <div className="pocket-grid">
      <article className={`pocket-card total${total < 0 ? ' overdue' : ''}`}>
        <span className="pocket-label"><Wallet size={15}/>Total remaining</span>
        <strong>{money(total, currency)}</strong>
        <p>{money(opening, currency)} opening {flow < 0 ? 'less' : 'plus'} {money(Math.abs(flow), currency)} from confirmed entries</p>
      </article>
      {wallets.map(item => <PocketCard key={item.payment_method} method={item.payment_method} entry={item} currency={currency}/>)}
    </div>
    <div className="balance-detail">
      {unassigned !== 0 && <p className="balance-unassigned">
        {money(unassigned, currency)} of the opening balance is not in a payment method yet — split it in Settings to
        see where each rupee is held.
      </p>}
      {others.length ? <div className="balance-methods">
        {others.map(item => <div className="balance-method" key={item.payment_method}>
          <span className="balance-method-name">Balance in {item.payment_method}</span>
          <strong className={count(item.balance_minor) < 0 ? 'negative' : ''}>{money(item.balance_minor, currency)}</strong>
          <span className="balance-method-note">
            {count(item.opening_minor) ? `${money(item.opening_minor, currency)} opening · ` : ''}
            {count(item.transaction_count)} {count(item.transaction_count) === 1 ? 'entry' : 'entries'}
          </span>
          <span className="balance-method-flow">
            in {money(item.income_minor, currency)} · out {money(item.expenses_minor, currency)}
            {(count(item.transfer_in_minor) || count(item.transfer_out_minor))
              ? ` · transferred ${money(count(item.transfer_in_minor) + count(item.transfer_out_minor), currency)}` : ''}
          </span>
        </div>)}
      </div> : <p className="balance-empty">
        UPI and cash are the only pockets holding money right now. Split your opening balance in Settings, or use
        another payment method on a transaction, to see more here.
      </p>}
    </div>
  </div>
}
