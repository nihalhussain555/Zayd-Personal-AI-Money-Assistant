// Vite reads VITE_* variables at BUILD time.
// On Vercel they must be set in Settings → Environment Variables, then redeploy.

let raw = (import.meta.env.VITE_API_BASE_URL || '').trim()

// If someone forgets the protocol, add https:// so the browser doesn't treat it as a path.
if (raw && !/^https?:\/\//i.test(raw)) raw = `https://${raw}`

// Local dev uses your FastAPI server; production never falls back to localhost.
export const API_BASE_URL = (raw || (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')).replace(/\/+$/, '')

export const API_CONFIGURED = Boolean(API_BASE_URL)

if (!API_CONFIGURED) {
  console.error('[Zayd] VITE_API_BASE_URL is not set. Add it in Vercel → Settings → Environment Variables and redeploy.')
}