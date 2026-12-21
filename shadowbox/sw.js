// The entire game lives in one HTML file. A new copy can be cached without
// changing the code currently running or touching any localStorage records.
const base = self.registration.scope
const cacheName = 'shadowbox-shell-v1:' + base
const entry = new URL('index.html', base).href
const assets = ['index.html', 'manifest.webmanifest', 'icon.svg', 'apple-touch-icon.png',
  'icon-192.png', 'icon-512.png', 'maskable-512.png'].map(file => new URL(file, base).href)

async function latest(url) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)
  try {
    const response = await fetch(url, {cache: 'no-store', signal: controller.signal})
    if (response.status !== 200 || response.redirected) throw Error('Asset unavailable')
    // Read the complete file before replacing a playable copy.
    if (url === entry) {
      const html = await response.clone().text()
      if (!html.includes('<title>Shadowbox by SamuraiCode</title>') || !html.includes('<!-- shadowbox-end -->'))
        throw Error('Incomplete game')
    }
    return response
  } finally {
    clearTimeout(timeout)
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const responses = await Promise.all(assets.map(latest))
    const cache = await caches.open(cacheName)
    await Promise.all(assets.map((url, i) => cache.put(url, responses[i])))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

async function refresh(url) {
  const response = await latest(url)
  try {
    const cache = await caches.open(cacheName)
    await cache.put(url, response.clone())
  } catch {
    // A full cache should not prevent online play.
  }
  return response
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  const file = url.href === base ? entry : url.href
  if (!assets.includes(file)) return
  event.respondWith((async () => {
    try {
      return await refresh(file)
    } catch {
      const cache = await caches.open(cacheName)
      return await cache.match(file) || Response.error()
    }
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'refresh-game') event.waitUntil(refresh(entry).catch(() => {}))
})
