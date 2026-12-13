// A small service worker so the app can be added to a home screen and opens
// offline. It never touches the API or auth: those must always hit the network.
const CACHE = 'kinthos-v1'
const SHELL = ['/', '/app', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  event.respondWith(
    fetch(request)
      .then((response) => {
        const cacheable = response.ok && (request.destination === 'image' || request.destination === 'font' || url.pathname.startsWith('/assets/'))
        if (cacheable) caches.open(CACHE).then((cache) => cache.put(request, response.clone()))
        return response
      })
      .catch(async () => {
        const cached = await caches.match(request)
        if (cached) return cached
        if (request.mode === 'navigate') {
          const shell = await caches.match('/')
          if (shell) return shell
        }
        return new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } })
      }),
  )
})
