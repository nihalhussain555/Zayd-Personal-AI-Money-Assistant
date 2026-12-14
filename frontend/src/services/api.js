import axios from 'axios'
import { API_BASE_URL, API_CONFIGURED } from '../config/env.js'
import { TRANSACTION_FETCH_CAP, TRANSACTION_PAGE_SIZE } from '../constants/index.js'
import { isAbort } from '../utils/errors.js'

// Render free tier sleeps when idle; the first request can be slow but should not hang forever.
const READ_TIMEOUT_MS = 30000
// Zayd AI waits on the model provider, so it gets a longer budget than ordinary reads.
const ASSISTANT_TIMEOUT_MS = 75000

const api = axios.create({ baseURL: API_BASE_URL, timeout: READ_TIMEOUT_MS })
const ACCESS = 'zayd.access'
const REFRESH = 'zayd.refresh'
const SESSION_EVENTS = 'zayd:session-expired'

// Endpoints where a 401 is an expected answer, not a signal to refresh.
const NEVER_RETRY = ['/api/auth/login', '/api/auth/register', '/api/auth/refresh',
  '/api/auth/forgot-password', '/api/auth/reset-password', '/api/auth/logout']

api.interceptors.request.use((config) => {
  if (!API_CONFIGURED) {
    const error = new Error('API URL not configured')
    error.code = 'ZAYD_NO_API_URL'
    throw error
  }
  const token = sessionStorage.getItem(ACCESS)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let refreshing
api.interceptors.response.use((response) => response, async (error) => {
  const original = error.config
  const url = original?.url || ''
  const refreshable = original && !original._retried && !NEVER_RETRY.some(path => url.startsWith(path))
  if (error.response?.status !== 401 || !refreshable) {
    if (error.response?.status === 401 && !isAbort(error)) notifySessionExpired()
    throw error
  }
  original._retried = true
  const refresh = sessionStorage.getItem(REFRESH)
  if (!refresh) { clearSession(); notifySessionExpired(); throw error }
  refreshing ||= axios.post(`${API_BASE_URL}/api/auth/refresh`, { refresh_token: refresh })
    .then(({ data }) => { saveSession(data); return data.access_token })
    .catch(refreshError => {
      // Only a server-side rejection proves the session is dead. A network failure
      // (offline, Render cold start) must leave the tokens alone so the user stays in.
      if (refreshError?.response) { clearSession(); notifySessionExpired() }
      return null
    })
    .finally(() => { refreshing = null })
  const token = await refreshing
  if (!token) throw error
  original.headers.Authorization = `Bearer ${token}`
  return api(original)
})

export function onSessionExpired(handler) {
  window.addEventListener(SESSION_EVENTS, handler)
  return () => window.removeEventListener(SESSION_EVENTS, handler)
}

function notifySessionExpired() {
  window.dispatchEvent(new Event(SESSION_EVENTS))
}

// Ping the server so a sleeping backend starts waking while the user types.
export function wakeApi() {
  if (!API_CONFIGURED) return Promise.resolve(null)
  return api.get('/api/health', { timeout: 10000 }).then(response => response.data).catch(() => null)
}

export function saveSession(pair) {
  sessionStorage.setItem(ACCESS, pair.access_token)
  sessionStorage.setItem(REFRESH, pair.refresh_token)
}
export function clearSession() { sessionStorage.removeItem(ACCESS); sessionStorage.removeItem(REFRESH) }
export function hasSession() { return Boolean(sessionStorage.getItem(ACCESS)) }

export const authApi = {
  async register(payload) {
    const { data } = await api.post('/api/auth/register', payload); saveSession(data); return data.user
  },
  async login(payload) {
    const { data } = await api.post('/api/auth/login', payload); saveSession(data); return data.user
  },
  async me(config = {}) { const { data } = await api.get('/api/auth/me', config); return data },
  async updateProfile(payload) { const { data } = await api.put('/api/auth/me', payload); return data },
  async forgotPassword(payload) { const { data } = await api.post('/api/auth/forgot-password', payload); return data },
  async resetPassword(payload) { const { data } = await api.post('/api/auth/reset-password', payload); return data },
  async logout() {
    try { await api.post('/api/auth/logout', { refresh_token: sessionStorage.getItem(REFRESH) }) }
    finally { clearSession() }
  },
}

export const financeApi = {
  async categories(type, config = {}) { const { data } = await api.get('/api/categories', { ...config, params: { type } }); return data },
  async transactions(params = {}, config = {}) { const { data } = await api.get('/api/transactions', { ...config, params }); return data },
  async transaction(id, config = {}) { const { data } = await api.get(`/api/transactions/${id}`, config); return data },
  async daily(day, config = {}) { const { data } = await api.get('/api/dashboard/daily', { ...config, params: { day } }); return data },
  async balances(config = {}) { const { data } = await api.get('/api/dashboard/balances', config); return data },
  async createTransaction(payload) { const { data } = await api.post('/api/transactions', payload); return data },
  async updateTransaction(id, payload) { const { data } = await api.put(`/api/transactions/${id}`, payload); return data },
  async deleteTransaction(id) { const { data } = await api.delete(`/api/transactions/${id}`); return data },
  async createCategory(payload) { const { data } = await api.post('/api/categories', payload); return data },
  async updateCategory(id, payload) { const { data } = await api.put(`/api/categories/${id}`, payload); return data },
  async deleteCategory(id, reassignToCategoryId) {
    const { data } = await api.delete(`/api/categories/${id}`, {
      data: { reassign_to_category_id: reassignToCategoryId || null },
    })
    return data
  },
}

// Walks the paginated endpoint but stops at a hard ceiling so a large history
// cannot pin the main thread with dozens of sequential requests.
export async function fetchAllTransactions(params = {}, config = {}) {
  const first = await financeApi.transactions({ ...params, page: 1, page_size: TRANSACTION_PAGE_SIZE }, config)
  const items = [...(first.items || [])]
  let page = 2
  while (items.length < (first.total || 0) && items.length < TRANSACTION_FETCH_CAP) {
    if (config.signal?.aborted) return { items, total: first.total || 0, truncated: true }
    // eslint-disable-next-line no-await-in-loop
    const next = await financeApi.transactions({ ...params, page, page_size: TRANSACTION_PAGE_SIZE }, config)
    if (!next.items?.length) break
    items.push(...next.items)
    page += 1
  }
  return { items, total: first.total || 0, truncated: items.length < (first.total || 0) }
}

export const budgetApi = {
  async list(config = {}) { const { data } = await api.get('/api/budgets', config); return data },
  async create(payload) { const { data } = await api.post('/api/budgets', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/api/budgets/${id}`, payload); return data },
  async remove(id) { const { data } = await api.delete(`/api/budgets/${id}`); return data },
}

export const analyticsApi = {
  async summary(params = {}, config = {}) { const { data } = await api.get('/api/analytics/summary', { ...config, params }); return data },
}

export const dashboardApi = {
  async overview(month, config = {}) { const { data } = await api.get('/api/dashboard/overview', { params: { month }, ...config }); return data },
}

export const savingsApi = {
  async list(config = {}) { const { data } = await api.get('/api/savings-goals', config); return data },
  async create(payload) { const { data } = await api.post('/api/savings-goals', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/api/savings-goals/${id}`, payload); return data },
  async contribute(id, payload) { const { data } = await api.post(`/api/savings-goals/${id}/contributions`, payload); return data },
  async remove(id) { const { data } = await api.delete(`/api/savings-goals/${id}`); return data },
}

export const assistantApi = {
  async conversations(config = {}) { const { data } = await api.get('/api/ai/conversations', config); return data },
  async createConversation(payload = {}) { const { data } = await api.post('/api/ai/conversations', payload); return data },
  async messages(id, config = {}) { const { data } = await api.get(`/api/ai/conversations/${id}/messages`, config); return data },
  async sendMessage(id, payload) {
    const { data } = await api.post(`/api/ai/conversations/${id}/messages`, payload, { timeout: ASSISTANT_TIMEOUT_MS })
    return data
  },
  async confirm(id, previewId) { const { data } = await api.post(`/api/ai/conversations/${id}/confirm`, { preview_id: previewId }); return data },
  async cancel(id, previewId) { const { data } = await api.post(`/api/ai/conversations/${id}/cancel`, { preview_id: previewId }); return data },
  async removeConversation(id) { const { data } = await api.delete(`/api/ai/conversations/${id}`); return data },
}

