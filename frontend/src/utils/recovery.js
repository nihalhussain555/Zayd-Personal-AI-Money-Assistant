const KEY = 'zayd.recovery'
const WINDOW_MS = 120000

// A purged chunk on Vercel can make every reload fail the same way, so auto
// recovery is limited to one attempt per window and then stops asking.
export function canAutoReload() {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0)
    if (last && Date.now() - last < WINDOW_MS) return false
    sessionStorage.setItem(KEY, String(Date.now()))
    return true
  } catch {
    return false
  }
}

export function resetRecovery() {
  try { sessionStorage.removeItem(KEY) } catch { /* storage disabled */ }
}

export function autoReload() {
  if (!canAutoReload()) return false
  window.location.reload()
  return true
}
