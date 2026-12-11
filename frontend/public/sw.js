/* Zayd app-shell service worker.
 * Rules that matter for a money app:
 *  - /api/ is never read from or written to any cache.
 *  - index.html is only ever served from the versioned precache, so a stale shell can
 *    never point at purged hashed assets.
 *  - everything is same-origin.
 * Bump SHELL_VERSION when you ship: that re-precaches the shell and drops old caches.
 */
const SHELL_VERSION = 'zayd-v1'
const SHELL_CACHE = `${SHELL_VERSION}-shell`
const STATIC_CACHE = `${SHELL_VERSION}-static`
const APP_SHELL = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/zayd-icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
]
const API_PREFIX = '/api/'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE)
    // One bad shell file must not abort the whole install.
    await Promise.allSettled(APP_SHELL.map(path => cache.add(new Request(path, { cache: 'reload' }))))
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => !key.startsWith(SHELL_VERSION)).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'ZAYD_SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith(API_PREFIX)) return

  if (request.mode === 'navigate') {
    event.respondWith(navigation(request))
    return
  }
  event.respondWith(staticAsset(request))
})

async function navigation(request) {
  try {
    return await fetch(request)
  } catch (error) {
    const cache = await caches.open(SHELL_CACHE)
    return (await cache.match(request.url, { ignoreSearch: true }))
      || (await cache.match('/index.html'))
      || (await cache.match('/offline.html'))
      || Response.error()
  }
}

async function staticAsset(request) {
  const cached = await caches.match(request)
  if (cached) return cached

  const response = await fetch(request)
  if (response.ok && response.type === 'basic') {
    const cache = await caches.open(STATIC_CACHE)
    cache.put(request, response.clone())
  }
  return response
}
