// Network first: a new deploy shows up right away, and the saved copy is only for being offline.
// Raise the number on every deploy.
const CACHE = 'sbs-v4';
const SHELL = ['/', '/style.css', '/core.js', '/reminders.js', '/food.js', '/scanner.js', '/app.js', '/manifest.json', '/icons/icon-192.png', '/vendor/firebase-app-compat.js', '/vendor/firebase-auth-compat.js', '/vendor/firebase-firestore-compat.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Never touch server answers, other sites, or the scanner test page
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/.netlify/') || url.pathname.startsWith('/scan-test')) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok && !url.search) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))));
});

self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch (x) { /* show the plain version */ }
  // iPhones turn alerts off for apps that receive one and don't show it
  e.waitUntil(self.registration.showNotification(m.title || 'Stone by Stone', { body: m.body || '', tag: m.tag || 'stone', icon: '/icons/icon-192.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => (all.length ? all[0].focus() : self.clients.openWindow('/'))));
});
