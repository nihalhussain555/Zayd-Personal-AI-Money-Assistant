import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx'
import { UpdatePrompt } from './components/common/UpdatePrompt.jsx'
import { clearSession } from './services/api.js'
import { registerServiceWorker } from './services/updater.js'
import { THEME_STORAGE_KEY } from './constants/index.js'
import { isChunkLoadError, reportError } from './utils/errors.js'
import { autoReload, resetRecovery } from './utils/recovery.js'
import './styles/global.css'
import './styles/dashboard.css'

const root = ReactDOM.createRoot(document.getElementById('root'))

// Settings is the only place that applies data-theme, so a refresh used to drop back to light
// while still remembering dark as the chosen option.
document.documentElement.dataset.theme = localStorage.getItem(THEME_STORAGE_KEY) || 'light'

root.render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary
        variant="app"
        scope="app"
        onSignOut={() => { clearSession(); window.location.replace('/login') }}
      >
        <App/>
        <UpdatePrompt/>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
)

window.__zaydBooted = true
resetRecovery()
const bootFallback = document.getElementById('boot-fallback')
if (bootFallback) bootFallback.hidden = true

window.addEventListener('unhandledrejection', event => {
  if (isChunkLoadError(event.reason)) {
    reportError(event.reason, { scope: 'chunk-load' })
    autoReload()
    return
  }
  reportError(event.reason, { scope: 'unhandled-rejection' })
})

window.addEventListener('error', event => {
  if (event.error) reportError(event.error, { scope: 'window-error' })
})

// Dev serves modules from a different port and hot-reloads file names, so a worker
// there would only cache stale chunks.
if (import.meta.env.PROD) registerServiceWorker()
