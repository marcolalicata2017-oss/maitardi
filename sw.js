const CACHE = 'sharpmeet-v3';
const FILE = ['.', 'index.html', 'manifest.webmanifest', 'icona.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then(r => {
        const copia = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
        return r;
      }).catch(() => caches.match(e.request))
    );
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (err) { d = {titolo: 'SharpMeet', testo: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.titolo || 'SharpMeet', {
    body: d.testo || '', tag: d.tag || 'sharpmeet', requireInteraction: true
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({type: 'window'}).then(cs => cs.length ? cs[0].focus() : clients.openWindow('.')));
});
