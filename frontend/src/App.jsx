import { useEffect, useState } from 'react'
import { WalletCards } from 'lucide-react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { authApi, clearSession, hasSession, onSessionExpired } from './services/api.js'
import { AppDataProvider } from './context/AppDataContext.jsx'
import { AppLayout } from './layouts/AppLayout.jsx'
import { BootFailure } from './components/common/BootFailure.jsx'
import { AuthPage } from './pages/AuthPage.jsx'
import { errorText, isAbort } from './utils/errors.js'

function BootScreen() {
  return <div className="loading-screen">
    <span className="brand-mark"><WalletCards size={19}/></span>
    Loading your space…
  </div>
}

export default function App() {
  const [user, setUser] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [bootError, setBootError] = useState('')
  const [ready, setReady] = useState(() => !hasSession())

  useEffect(() => {
    if (!hasSession()) { setReady(true); return undefined }
    const controller = new AbortController()
    let active = true
    setReady(false)
    setBootError('')
    authApi.me({ signal: controller.signal })
      .then(setUser)
      .catch(error => {
        if (!active || isAbort(error)) return
        // A server answer proves the token is dead; a network failure does not, so
        // an offline cold start must not throw away working credentials.
        if (error.response) clearSession()
        else setBootError(errorText(error, 'Could not reach the Zayd server.'))
      })
      .finally(() => { if (active) setReady(true) })
    return () => { active = false; controller.abort() }
  }, [attempt])

  useEffect(() => onSessionExpired(() => setUser(null)), [])

  useEffect(() => {
    if (!bootError) return undefined
    const retry = () => setAttempt(current => current + 1)
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [bootError])

  const logout = async () => {
    try { await authApi.logout() } finally { setUser(null) }
  }

  if (!ready) return <BootScreen/>
  if (!user && bootError) {
    return <BootFailure message={bootError} onRetry={() => setAttempt(current => current + 1)}/>
  }

  return <Routes>
    <Route path="/login" element={user
      ? <Navigate to="/dashboard" replace/>
      : <AuthPage mode="login" onAuthenticated={setUser}/>}
    />
    <Route path="/register" element={user
      ? <Navigate to="/dashboard" replace/>
      : <AuthPage mode="register" onAuthenticated={setUser}/>}
    />
    <Route path="/*" element={user
      ? <AppDataProvider user={user} onUserUpdated={setUser} onLogout={logout}><AppLayout/></AppDataProvider>
      : <Navigate to="/login" replace/>}
    />
  </Routes>
}
