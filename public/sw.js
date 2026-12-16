// Trend Shop service worker: an offline page, and cached static files and product images.
// Pages themselves are never cached, so prices, carts and accounts are always fresh.
const VERSION = 'v1'
const OFFLINE = '/offline'
const ASSETS = `assets-${VERSION}`

// keep the cache to the newest few hundred files
async function trim(c, max = 400) {
  const keys = await c.keys()
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) if (!k.url.endsWith(OFFLINE)) await c.delete(k)
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(ASSETS).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== ASSETS).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)))
    return
  }
  // file names under /_next/static and public images change when their content does: safe to keep
  if (url.pathname.startsWith('/_next/static/') || (url.pathname.startsWith('/media/') && url.pathname.endsWith('.webp')) || url.pathname.startsWith('/icons/')) {
    e.respondWith(caches.open(ASSETS).then(async (c) => {
      const hit = await c.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok) { await c.put(req, res.clone()); trim(c) }
      return res
    }))
  }
})
