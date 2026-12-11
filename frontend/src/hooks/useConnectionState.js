import { useOnlineStatus, useServerStatus } from './useConnection.js'
import { useOutbox } from './useOutbox.js'

// One view of "can I reach the server, and is anything still waiting to sync".
export function useConnectionState(onSynced) {
  const online = useOnlineStatus()
  const server = useServerStatus()
  const outbox = useOutbox(online, onSynced)
  return {
    online,
    server: online ? server.status : 'offline',
    label: server.label,
    check: server.check,
    pending: outbox.count,
    drafts: outbox.drafts,
    syncing: outbox.syncing,
    sync: outbox.sync,
  }
}
