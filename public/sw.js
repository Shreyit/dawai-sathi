// Offline cache: hashed build assets are cache-first; the page and API stay network-first.
const CACHE = 'dawai-saathi-v1'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(['/', '/favicon.svg'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then(hit => hit ?? fetch(request).then(response => {
      const copy = response.clone()
      if (response.ok) caches.open(CACHE).then(cache => cache.put(request, copy))
      return response
    })))
    return
  }
  event.respondWith(fetch(request).then(response => {
    const copy = response.clone()
    if (response.ok && request.mode === 'navigate') caches.open(CACHE).then(cache => cache.put('/', copy))
    return response
  }).catch(() => caches.match(request).then(hit => hit ?? caches.match('/'))))
})
