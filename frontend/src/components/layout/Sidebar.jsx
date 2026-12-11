import { Link, useNavigate } from 'react-router-dom'
import { MoreHorizontal, Sparkles, WalletCards } from 'lucide-react'
import { PAGE_META } from '../../constants/index.js'

export function Sidebar({ user, activePath, open }) {
  const navigate = useNavigate()
  return <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
    <Link className="brand sidebar-brand" to="/dashboard">
      <span className="brand-mark"><WalletCards size={21}/></span>
      <span>Zayd<span className="brand-dot">.</span></span>
    </Link>
    <div className="sidebar-label">YOUR MONEY</div>
    <nav className="side-nav">
      {Object.entries(PAGE_META).map(([path, [label, Icon]]) => <Link
        key={path}
        to={path}
        className={`nav-link ${activePath === path ? 'active' : ''}`}
      >
        <Icon size={17}/><span>{label}</span>
        {path === '/assistant' && <span className="nav-new">AI</span>}
      </Link>)}
    </nav>
    <div className="sidebar-bottom">
      <div className="side-tip"><Sparkles size={16}/><div><strong>Small steps add up</strong><span>Stay curious about your money.</span></div></div>
      <button className="profile-link" onClick={() => navigate('/settings')}>
        <span className="avatar">{(user.name || 'Z').slice(0, 1).toUpperCase()}</span>
        <span className="profile-copy"><strong>{user.name}</strong><small>Personal account</small></span>
        <MoreHorizontal size={17}/>
      </button>
    </div>
  </aside>
}
