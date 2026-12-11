export function errorText(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || error?.name === 'AbortError') {
    return 'Request cancelled.'
  }
  const where = `${error?.config?.baseURL || '(no base URL)'}${error?.config?.url || ''}`
  if (error?.code === 'ZAYD_NO_API_URL') return 'VITE_API_BASE_URL is missing in this build.'
  if (error?.code === 'ECONNABORTED') {
    return 'The server took too long to answer. Your data is safe — try again in a moment.'
  }
  if (!error?.response) {
    return `Could not reach the server at ${where} (${error?.code || error?.message || 'offline'}).`
  }
  const detail = error.response.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map(item => item?.msg).filter(Boolean).join(', ') || fallback
  }
  if (error.response.status === 429) return 'Too many requests right now. Please wait a few seconds.'
  return `${fallback} [HTTP ${error.response.status} from ${where}]`
}

export function requestId(error) {
  return error?.response?.headers?.['x-request-id'] || ''
}

export function isAbort(error) {
  return error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || error?.name === 'AbortError'
}

export function isChunkLoadError(error) {
  const message = `${error?.message || error} `
  return /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unexpected token '<'/i
    .test(message)
}

// Kept deliberately small: boundaries log with context, they never swallow silently.
export function reportError(error, context = {}) {
  const detail = { scope: context.scope || 'unknown', requestId: context.requestId || '' }
  console.error('[Zayd]', detail.scope, error, detail.requestId && `request-id=${detail.requestId}`)
}
