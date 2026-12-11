import { useCallback, useEffect, useRef, useState } from 'react'
import { flushOutbox, pendingDrafts, subscribeToOutbox } from '../services/offline.js'

// `onSynced(count)` runs after drafts reach the server, so the app can refetch
// instead of leaving a queued entry invisible until the next manual refresh.
export function useOutbox(online, onSynced) {
  const [drafts, setDrafts] = useState(() => pendingDrafts())
  const [syncing, setSyncing] = useState(false)
  const synced = useRef(onSynced)
  synced.current = onSynced

  useEffect(() => subscribeToOutbox(setDrafts), [])
  useEffect(() => {
    if (!online || !drafts.length) return
    let cancelled = false
    setSyncing(true)
    flushOutbox()
      .then(result => {
        if (cancelled) return
        if (result.synced || result.failed) setDrafts(pendingDrafts())
        if (result.synced) synced.current?.(result.synced)
      })
      .finally(() => { if (!cancelled) setSyncing(false) })
    return () => { cancelled = true }
  }, [online, drafts.length])

  const sync = useCallback(async () => {
    setSyncing(true)
    try {
      const result = await flushOutbox()
      if (result.synced) synced.current?.(result.synced)
    } finally {
      setDrafts(pendingDrafts())
      setSyncing(false)
    }
  }, [])

  return { drafts, count: drafts.length, syncing, sync }
}
