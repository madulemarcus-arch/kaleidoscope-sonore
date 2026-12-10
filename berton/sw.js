const CACHE = 'berton-v6';
const FILES = ['./', 'index.html', 'app.js', 'brands.js', 'conf.js', 'config.js', 'vendor/supabase.js', 'vendor/591.supabase.js', 'vendor/livekit-client.umd.js',
  'manifest-kisaala.webmanifest', 'manifest-bosenga.webmanifest', 'manifest-construction.webmanifest',
  'logo-kisaala.png', 'logo-bosenga.png', 'logo-construction.svg',
  'icon-kisaala-180.png', 'icon-kisaala-192.png', 'icon-kisaala-512.png',
  'icon-bosenga-180.png', 'icon-bosenga-192.png', 'icon-bosenga-512.png',
  'icon-construction-180.png', 'icon-construction-192.png', 'icon-construction-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
// Caches are shared by every app of this origin: only delete Berton's own old ones.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('berton-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first so updates show up; cache fallback when offline (the app keeps working without a connection).
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
