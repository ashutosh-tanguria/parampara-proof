/* global self, caches */
const CACHE = 'pp-public-lessons-v1'
const READER = '/offline-lessons.html'
const PACK = '/api/lessons'
const PUBLIC = [READER, '/offline-lessons.js', '/offline-lessons.css', '/favicon.svg', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PUBLIC)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(async (keys) => {
    await Promise.all(keys.filter((key) => key.startsWith('pp-public-lessons-') && key !== CACHE).map((key) => caches.delete(key)))
    await self.clients.claim()
  }))
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  if (!url.search && PUBLIC.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((cached) => cached || fetch(event.request)))
    return
  }
  if (url.pathname === PACK && !url.search) {
    event.respondWith((async () => {
      try {
        const response = await fetch(PACK, { credentials: 'omit', cache: 'no-store' })
        if (!response.ok) throw new Error('Lessons unavailable')
        const cache = await caches.open(CACHE)
        await cache.put(PACK, response.clone())
        return response
      } catch {
        return await caches.match(PACK) ?? new Response('Reconnect to save the lesson pack.', { status: 503 })
      }
    })())
    return
  }
  if (event.request.mode === 'navigate' && /^\/learn(?:\/[a-z0-9-]+)?\/?$/.test(url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(READER)))
  }
})
