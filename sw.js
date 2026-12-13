// Keeps the app's own files on the phone so it opens offline. Your data is never cached here (the app saves its last copy itself).
const V = 'db-v15', FILES = ['./', 'index.html', 'app.js', 'data.js', 'format.js', 'charts.js', 'router.js', 'recent.js', 'history.js', 'settings.js', 'swipe.js', 'manifest.webmanifest', 'icon-192.png', 'icon-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;            // never touch requests to Google
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});
