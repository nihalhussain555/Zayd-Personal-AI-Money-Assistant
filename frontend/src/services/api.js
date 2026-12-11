import axios from 'axios'
import { API_BASE_URL, API_CONFIGURED } from '../config/env.js'

// Render free tier sleeps when idle; the first request can take ~30–60s.
const api = axios.create({ baseURL: API_BASE_URL, timeout: 70000 })
const ACCESS = 'zayd.access'
const REFRESH = 'zayd.refresh'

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
  if (error.response?.status !== 401 || original?._retried || original?.url?.includes('/api/auth/')) throw error
  original._retried = true
  const refresh = sessionStorage.getItem(REFRESH)
  if (!refresh) { clearSession(); throw error }
  refreshing ||= axios.post(`${API_BASE_URL}/api/auth/refresh`, { refresh_token: refresh })
    .then(({ data }) => { saveSession(data); return data.access_token })
    .catch(() => { clearSession(); return null })
    .finally(() => { refreshing = null })
  const token = await refreshing
  if (!token) throw error
  original.headers.Authorization = `Bearer ${token}`
  return api(original)
})

// Ping the server so a sleeping backend starts waking while the user types.
export function wakeApi() {
  if (!API_CONFIGURED) return
  api.get('/api/health').catch(() => {})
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
  async me() { const { data } = await api.get('/api/auth/me'); return data },
  async updateProfile(payload) { const { data } = await api.put('/api/auth/me', payload); return data },
  async forgotPassword(payload) { const { data } = await api.post('/api/auth/forgot-password', payload); return data },
  async resetPassword(payload) { const { data } = await api.post('/api/auth/reset-password', payload); return data },
  async logout() {
    try { await api.post('/api/auth/logout', { refresh_token: sessionStorage.getItem(REFRESH) }) }
    finally { clearSession() }
  },
}

export const financeApi = {
  async categories(type) { const { data } = await api.get('/api/categories', { params: { type } }); return data },
  async transactions(params = {}) { const { data } = await api.get('/api/transactions', { params }); return data },
  async transaction(id) { const { data } = await api.get(`/api/transactions/${id}`); return data },
  async daily(day) { const { data } = await api.get('/api/dashboard/daily', { params: { day } }); return data },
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

export const budgetApi = {
  async list() { const { data } = await api.get('/api/budgets'); return data },
  async create(payload) { const { data } = await api.post('/api/budgets', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/api/budgets/${id}`, payload); return data },
  async remove(id) { const { data } = await api.delete(`/api/budgets/${id}`); return data },
}

export const analyticsApi = {
  async summary(params = {}) { const { data } = await api.get('/api/analytics/summary', { params }); return data },
}

export const dashboardApi = {
  async overview(month) { const { data } = await api.get('/api/dashboard/overview', { params: { month } }); return data },
}

export const savingsApi = {
  async list() { const { data } = await api.get('/api/savings-goals'); return data },
  async create(payload) { const { data } = await api.post('/api/savings-goals', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/api/savings-goals/${id}`, payload); return data },
  async contribute(id, payload) { const { data } = await api.post(`/api/savings-goals/${id}/contributions`, payload); return data },
  async remove(id) { const { data } = await api.delete(`/api/savings-goals/${id}`); return data },
}

export const assistantApi = {
  async conversations() { const { data } = await api.get('/api/ai/conversations'); return data },
  async createConversation(payload = {}) { const { data } = await api.post('/api/ai/conversations', payload); return data },
  async messages(id) { const { data } = await api.get(`/api/ai/conversations/${id}/messages`); return data },
  async sendMessage(id, payload) { const { data } = await api.post(`/api/ai/conversations/${id}/messages`, payload); return data },
  async confirm(id, previewId) { const { data } = await api.post(`/api/ai/conversations/${id}/confirm`, { preview_id: previewId }); return data },
  async cancel(id, previewId) { const { data } = await api.post(`/api/ai/conversations/${id}/cancel`, { preview_id: previewId }); return data },
  async removeConversation(id) { const { data } = await api.delete(`/api/ai/conversations/${id}`); return data },
}