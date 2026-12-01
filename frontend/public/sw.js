/*
 * Service worker mínimo: permite instalar la aplicación.
 * No guarda datos en caché; siempre consulta al servidor
 * para que los tickets estén actualizados.
 */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  /* Red directa (sin caché). */
});
