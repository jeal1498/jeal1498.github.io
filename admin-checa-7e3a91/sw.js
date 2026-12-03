// Service worker de Admin: solo evita la caché de 10 min de GitHub Pages (pide cada archivo fresco al abrir).
// No guarda nada: Admin necesita internet de todos modos. Si cambia este archivo, sube V.
const V = 'admin-sw-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).catch(() => fetch(req)));
});
