import { useCallback, useEffect, useState } from 'react'
import { wakeApi } from '../services/api.js'

export function useOnlineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

export const SERVER_LABELS = {
  ready: 'Connected',
  checking: 'Connecting…',
  offline: 'Device offline',
  unreachable: 'Server not responding',
}

export function useServerStatus() {
  const [status, setStatus] = useState('checking')
  const check = useCallback(async () => {
    if (!navigator.onLine) { setStatus('offline'); return }
    setStatus('checking')
    const health = await wakeApi()
    setStatus(health ? 'ready' : 'unreachable')
  }, [])
  useEffect(() => {
    const goOffline = () => setStatus('offline')
    check()
    window.addEventListener('online', check)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', check)
      window.removeEventListener('offline', goOffline)
    }
  }, [check])
  return { status, label: SERVER_LABELS[status] || status, check }
}
