import { Link } from 'react-router-dom'
import { Activity, BarChart3, Home, Plus, Sparkles } from 'lucide-react'

export function MobileNav({ onAdd, activePath }) {
  const items = [['/dashboard', 'Home', Home], ['/activity', 'Activity', Activity]]
  return <nav className="mobile-nav">
    {items.map(([path, label, Icon]) => <Link key={path} to={path} className={activePath === path ? 'active' : ''}>
      <Icon size={19}/><span>{label}</span>
    </Link>)}
    <button className="mobile-add" onClick={onAdd} aria-label="Add transaction"><Plus size={21}/></button>
    <Link to="/assistant" className={activePath === '/assistant' ? 'active' : ''}><Sparkles size={19}/><span>Zayd</span></Link>
    <Link to="/analytics" className={activePath === '/analytics' ? 'active' : ''}><BarChart3 size={19}/><span>Analytics</span></Link>
  </nav>
}
