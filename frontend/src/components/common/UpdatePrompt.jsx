import { useEffect, useState } from 'react'
import { DownloadCloud } from 'lucide-react'
import { applyUpdate } from '../../services/updater.js'

// A waiting worker means a newer build is on the server. We never reload a financial
// app mid-entry, so the user picks the moment; the reload happens on controllerchange.
export function UpdatePrompt() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const onAvailable = () => setReady(true)
    window.addEventListener('zayd:update-available', onAvailable)
    return () => window.removeEventListener('zayd:update-available', onAvailable)
  }, [])

  if (!ready) return null

  return <div className="update-prompt" role="status">
    <DownloadCloud size={16}/>
    <span>A newer version of Zayd is ready.</span>
    <button onClick={() => { applyUpdate(); setReady(false) }}>Update now</button>
  </div>
}
