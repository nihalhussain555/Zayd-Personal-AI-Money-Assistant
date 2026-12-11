import { CalendarDays, LogOut, Menu } from 'lucide-react'
import { ConnectionBadge } from '../common/ConnectionBadge.jsx'
import { topbarDateLabel } from '../../utils/format.js'

export function Topbar({ user, pageTitle, PageIcon, connection, onToggleMenu, onOpenSettings, onSignOut }) {
  return <header className="topbar">
    <button className="mobile-menu-button" onClick={onToggleMenu} aria-label="Toggle navigation"><Menu size={19}/></button>
    <div className="topbar-title"><PageIcon size={17}/><span>{pageTitle}</span></div>
    <div className="topbar-right">
      <ConnectionBadge
        online={connection.online}
        server={connection.server}
        pending={connection.pending}
        syncing={connection.syncing}
        onRetry={connection.check}
      />
      <span className="today-label"><CalendarDays size={15}/>{topbarDateLabel(user.timezone)}</span>
      <button className="avatar top-avatar" onClick={onOpenSettings} aria-label="Open settings">{(user.name || 'Z').slice(0, 1).toUpperCase()}</button>
      <button className="top-logout" onClick={onSignOut} aria-label="Sign out"><LogOut size={16}/></button>
    </div>
  </header>
}
