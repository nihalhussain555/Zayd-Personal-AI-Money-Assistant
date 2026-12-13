import { useEffect, useState } from 'react'
import { ArrowRight, Bell, Check, Clock3, Moon, Shield, Sun } from 'lucide-react'
import { authApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { Panel } from '../components/common/Panel.jsx'
import { PAYMENT_METHODS, THEME_STORAGE_KEY, TIMEZONE_OPTIONS, avatarKey, reminderKey } from '../constants/index.js'
import { asArray } from '../utils/data.js'
import { errorText } from '../utils/errors.js'
import { amountInputValue, amountMinor, money } from '../utils/format.js'

function PreferenceToggle({ title, description, checked, onChange }) {
  return <div className="preference-row">
    <div><strong>{title}</strong><span>{description}</span></div>
    <button type="button" role="switch" aria-checked={checked} className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}><i/></button>
  </div>
}

/** Rupee strings per payment method, keeping any method the account already tracks. */
function allocationInputs(rows) {
  const stored = {}
  asArray(rows).forEach(item => {
    const value = Math.round(Number(item?.amount_minor) || 0)
    if (value && item?.payment_method) stored[item.payment_method] = amountInputValue(value)
  })
  const inputs = Object.fromEntries(PAYMENT_METHODS.map(method => [method, stored[method] || '']))
  Object.keys(stored).forEach(method => { if (!(method in inputs)) inputs[method] = stored[method] })
  return inputs
}

function splitRows(allocation) {
  return Object.entries(allocation)
    .map(([method, value]) => ({ payment_method: method, amount: value.trim() }))
    .filter(row => row.amount !== '' && Number.isFinite(Number(row.amount)) && Number(row.amount) !== 0)
}

function sameSplit(stored, rows) {
  const before = Object.fromEntries(asArray(stored).map(item => [item.payment_method, Math.round(Number(item.amount_minor) || 0)]))
  const after = Object.fromEntries(rows.map(row => [row.payment_method, amountMinor(row.amount)]))
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .every(name => (before[name] || 0) === (after[name] || 0))
}

export default function SettingsPage() {
  const { user, onUserUpdated, reload, setToast } = useAppData()
  const [name, setName] = useState(user.name)
  const [timezone, setTimezone] = useState(user.timezone || 'Asia/Kolkata')
  const [openingBalance, setOpeningBalance] = useState(() => amountInputValue(user.opening_balance_minor))
  const [allocation, setAllocation] = useState(() => allocationInputs(user.opening_balance_allocation))
  const [dailyReminder, setDailyReminder] = useState(Boolean(user.notification_preferences?.daily_reminder))
  const [budgetWarning, setBudgetWarning] = useState(Boolean(user.notification_preferences?.budget_warning))
  const [weeklySummary, setWeeklySummary] = useState(Boolean(user.notification_preferences?.weekly_summary))
  const [monthlySummary, setMonthlySummary] = useState(Boolean(user.notification_preferences?.monthly_summary))
  const [avatar, setAvatar] = useState(() => localStorage.getItem(avatarKey(user.id)) || '')
  const [reminderTime, setReminderTime] = useState(() => localStorage.getItem(reminderKey(user.id)) || '20:00')
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) || 'light')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  const rows = splitRows(allocation)
  const enteredOpening = amountMinor(openingBalance.trim() || '0')
  const assignedOpening = rows.reduce((sum, row) => sum + amountMinor(row.amount), 0)
  const unassignedOpening = enteredOpening - assignedOpening
  const overAssigned = enteredOpening >= 0 ? assignedOpening > enteredOpening : assignedOpening < enteredOpening

  const keepRestInCash = () => setAllocation(current => ({
    ...current,
    Cash: amountInputValue(amountMinor(current.Cash || '0') + unassignedOpening),
  }))

  const save = async event => {
    event.preventDefault()
    const entered = openingBalance.trim()
    if (entered === '' || !Number.isFinite(Number(entered))) {
      setError('Enter the opening balance as a number, for example 4000 or 4000.50.')
      return
    }
    if (overAssigned) {
      setError(`Your split adds up to ${money(assignedOpening, user.currency)} but the opening balance is ${money(enteredOpening, user.currency)}.`)
      return
    }
    const balanceChanged = amountMinor(entered) !== Number(user.opening_balance_minor || 0)
    const splitChanged = !sameSplit(user.opening_balance_allocation, rows)
    setBusy(true)
    setError('')
    try {
      const updated = await authApi.updateProfile({
        name,
        timezone,
        currency: 'INR',
        ...(balanceChanged ? { opening_balance: entered } : {}),
        opening_balance_allocation: rows,
        notification_preferences: { daily_reminder: dailyReminder, budget_warning: budgetWarning, weekly_summary: weeklySummary, monthly_summary: monthlySummary },
      })
      onUserUpdated(updated)
      setOpeningBalance(amountInputValue(updated.opening_balance_minor))
      setAllocation(allocationInputs(updated.opening_balance_allocation))
      localStorage.setItem(reminderKey(user.id), reminderTime)
      // The calculated balance comes from the server, so refresh account data after it moves.
      if (balanceChanged || splitChanged) await reload()
      setToast(balanceChanged || splitChanged ? 'Settings and balance details saved.' : 'Settings saved to your account.')
    } catch (requestError) {
      setError(errorText(requestError, 'Could not save settings.'))
    } finally {
      setBusy(false)
    }
  }

  const requestPasswordReset = async () => {
    try {
      const response = await authApi.forgotPassword({ email: user.email })
      setToast(response.message || 'If an account exists, password reset instructions have been generated.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not request a password reset.'), 'error')
    }
  }

  const uploadAvatar = event => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      setToast('Choose an image smaller than 2 MB.', 'error')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      try {
        localStorage.setItem(avatarKey(user.id), reader.result)
        setAvatar(reader.result)
        setToast('Profile photo saved on this device.')
      } catch {
        setToast('Could not save this image on your device. Try a smaller file.', 'error')
      }
    }
    reader.onerror = () => setToast('Could not read this image.', 'error')
    reader.readAsDataURL(file)
  }

  return <div className="page-stack">
    <PageIntro eyebrow="YOUR ACCOUNT, YOUR WAY" title="Settings" description="Manage your profile, preferences, and the details behind your money picture."/>
    <form className="settings-layout" onSubmit={save}>
      <div className="settings-main">
        <Panel title="Profile" subtitle="The personal details connected to your account">
          <div className="profile-editor">
            <div className="avatar profile-avatar">
              {avatar ? <img src={avatar} alt="Your profile"/> : (name || 'Z').slice(0, 1).toUpperCase()}
            </div>
            <div>
              <strong>{name || 'Your profile'}</strong>
              <span>{user.email}</span>
              <label className="avatar-upload">Upload photo<input type="file" accept="image/*" onChange={uploadAvatar}/></label>
              <small>Photo is saved on this device only.</small>
            </div>
          </div>
          <div className="settings-fields">
            <label>Full name<input value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={80}/></label>
            <label>Email address<input value={user.email} disabled/><span className="field-note">Email changes aren’t available from this screen.</span></label>
            <label>Timezone<select value={timezone} onChange={event => setTimezone(event.target.value)}>
              {TIMEZONE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>Default currency<input value="Indian Rupee (INR)" disabled/><span className="field-note">The current API supports INR as the account currency.</span></label>
            <label>Opening balance<input type="number" step="0.01" inputMode="decimal" placeholder="0.00" value={openingBalance} onChange={event => setOpeningBalance(event.target.value)}/><span className="field-note">Combined with your confirmed transactions to calculate the balance shown on the dashboard.</span></label>
          </div>
        </Panel>
        <Panel title="Money at the start" subtitle="Split the opening balance into the pockets it actually sits in">
          <div className="allocation-rows">
            {Object.keys(allocation).map(method => <label key={method} className="allocation-row">
              <span>{method}</span>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                aria-label={`Opening balance in ${method}`}
                value={allocation[method]}
                onChange={event => setAllocation(current => ({ ...current, [method]: event.target.value }))}
              />
            </label>)}
          </div>
          <div className="allocation-summary">
            <span>
              {money(assignedOpening, user.currency)} assigned of {money(enteredOpening, user.currency)} opening balance
              {unassignedOpening !== 0 && !overAssigned ? ` · ${money(unassignedOpening, user.currency)} not assigned` : ''}
            </span>
            {unassignedOpening > 0 && <button className="secondary-button small-button" type="button" onClick={keepRestInCash}>Keep the rest in Cash</button>}
            {overAssigned && <strong className="allocation-warning">Split is {money(assignedOpening - enteredOpening, user.currency)} above the opening balance.</strong>}
          </div>
          <p className="field-note">
            The dashboard reports each pocket as its opening amount plus its confirmed transactions, so Balance in
            Cash and Balance in UPI add up to your total.
          </p>
        </Panel>
        <Panel title="Appearance" subtitle="Choose how Zayd looks on this device">
          <div className="appearance-options">
            <button type="button" className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}>
              <Sun size={18}/><span><strong>Light</strong><small>Clean and bright</small></span>{theme === 'light' && <Check size={16}/>}
            </button>
            <button type="button" className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}>
              <Moon size={18}/><span><strong>Dark</strong><small>Easy on the eyes</small></span>{theme === 'dark' && <Check size={16}/>}
            </button>
          </div>
        </Panel>
        <Panel title="Notifications" subtitle="Choose which updates matter to you">
          <div className="preference-list">
            <PreferenceToggle title="Daily reminder" description="A gentle nudge to log your day" checked={dailyReminder} onChange={setDailyReminder}/>
            <PreferenceToggle title="Budget warnings" description="When a category limit is getting close" checked={budgetWarning} onChange={setBudgetWarning}/>
            <PreferenceToggle title="Weekly summary" description="A short look at the week just ended" checked={weeklySummary} onChange={setWeeklySummary}/>
            <PreferenceToggle title="Monthly summary" description="Your month in review" checked={monthlySummary} onChange={setMonthlySummary}/>
          </div>
          <div className="reminder-time">
            <Clock3 size={16}/>
            <label>Reminder time<input type="time" value={reminderTime} onChange={event => setReminderTime(event.target.value)}/></label>
            <small>Time preference is saved on this device.</small>
          </div>
        </Panel>
        <Panel title="Security" subtitle="Keep your account protected">
          <div className="security-row">
            <span className="metric-icon blue"><Shield size={17}/></span>
            <div><strong>Password</strong><span>Request password reset instructions for {user.email}</span></div>
            <button className="secondary-button small-button" type="button" onClick={requestPasswordReset}>Reset password</button>
          </div>
        </Panel>
        {error && <div className="error-message" role="alert">{error}</div>}
        <button className="primary-button save-settings" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}<ArrowRight size={16}/></button>
      </div>
      <aside className="settings-side">
        <div className="account-card">
          <span className="eyebrow">YOUR ACCOUNT</span>
          <strong>{user.name}</strong>
          <span>{user.email}</span>
          <div className="account-detail"><span>Currency</span><b>INR · ₹</b></div>
          <div className="account-detail"><span>Timezone</span><b>{user.timezone}</b></div>
          <div className="account-detail"><span>Opening balance</span><b>{money(user.opening_balance_minor, user.currency)}</b></div>
        </div>
        <div className="settings-hint">
          <Bell size={16}/>
          <p>Notification preferences are stored with your profile. Push notifications will require PWA support and device permission.</p>
        </div>
      </aside>
    </form>
  </div>
}
