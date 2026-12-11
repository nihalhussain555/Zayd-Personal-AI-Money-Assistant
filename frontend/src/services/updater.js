import { reportError } from '../utils/errors.js'

const SW_URL = '/sw.js'
const UPDATE_EVENT = 'zayd:update-available'
let reloadedForUpdate = false

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadedForUpdate) return
    reloadedForUpdate = true
    window.location.reload()
  })
  navigator.serviceWorker.register(SW_URL).then(watch).catch(error => {
    reportError(error, { scope: 'service-worker' })
  })
}

function watch(registration) {
  const announce = () => window.dispatchEvent(new Event(UPDATE_EVENT))
  if (registration.waiting) announce()
  registration.addEventListener('updatefound', () => {
    const next = registration.installing
    if (!next) return
    next.addEventListener('statechange', () => {
      // A controller already exists, so this is an update and not the first install.
      if (next.state === 'installed' && navigator.serviceWorker.controller) announce()
    })
  })
}

export function applyUpdate() {
  return navigator.serviceWorker.getRegistration(SW_URL)
    .then(registration => registration?.waiting?.postMessage('ZAYD_SKIP_WAITING'))
    .catch(error => reportError(error, { scope: 'service-worker-update' }))
}
