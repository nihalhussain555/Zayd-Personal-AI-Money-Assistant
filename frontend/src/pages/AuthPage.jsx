import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Mail, Shield, Sparkles, WalletCards } from 'lucide-react'
import { authApi, wakeApi } from '../services/api.js'
import { errorText } from '../utils/errors.js'

export function AuthPage({ mode, onAuthenticated }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [waking, setWaking] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    setWaking(true)
    wakeApi().finally(() => { if (active) setWaking(false) })
    return () => { active = false }
  }, [])

  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const user = mode === 'register'
        ? await authApi.register({ name, email, password, timezone: 'Asia/Kolkata' })
        : await authApi.login({ email, password })
      onAuthenticated(user)
      navigate('/dashboard')
    } catch (requestError) {
      setError(errorText(requestError, 'Sign-in failed.'))
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-shell">
    <section className="auth-panel">
      <Link className="brand" to="/"><span className="brand-mark"><WalletCards size={21}/></span><span>Zayd<span className="brand-dot">.</span></span></Link>
      <div className="auth-copy">
        <span className="eyebrow"><Sparkles size={14}/> YOUR MONEY, YOUR DECISIONS</span>
        <h1>{mode === 'login' ? 'Good to see you again.' : 'A clearer view starts here.'}</h1>
        <p>{mode === 'login' ? 'Sign in and pick up where you left off.' : 'Create your personal space to track spending, income and savings.'}</p>
      </div>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <label>Your name<input autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Aanya Sharma" required minLength={2}/></label>}
        <label>Email address<span className="input-wrap"><Mail size={17}/><input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required/></span></label>
        <label>Password<span className="input-wrap"><Shield size={17}/><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" required minLength={mode === 'register' ? 8 : 1}/><button className="icon-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
        {error && <div role="alert" className="error-message">{error}</div>}
        <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}<ArrowRight size={17}/></button>
        {waking && <p className="server-note">Starting your secure server… a sleeping backend can take up to a minute on first request.</p>}
      </form>
      <p className="auth-switch">{mode === 'login' ? 'New to Zayd?' : 'Already have an account?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create an account' : 'Sign in'}</Link></p>
      <p className="privacy-note">Your financial information stays private and belongs to you.</p>
    </section>
    <aside className="auth-aside"><div className="aside-orb orb-one"/><div className="aside-orb orb-two"/><div className="aside-content"><div className="quote-icon">“</div><blockquote>Small steps today make a more confident tomorrow.</blockquote><p>Build a money habit that works for you.</p><div className="aside-caption"><span/> A calmer way to manage money</div></div><div className="aside-footer">PERSONAL FINANCE, MADE HUMAN</div></aside>
  </main>
}
