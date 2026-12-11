import { Gift, Receipt, ShoppingBag, Wallet } from 'lucide-react'

const ICONS = { gift: Gift, wallet: Wallet, receipt: Receipt }

export function CategoryIcon({ name, size = 18 }) {
  const Icon = ICONS[name] || ShoppingBag
  return <Icon size={size}/>
}
