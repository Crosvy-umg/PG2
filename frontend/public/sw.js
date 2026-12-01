/*
 * Service worker mínimo: permite instalar la aplicación.
 *
 * No intercepta peticiones (sin evento "fetch"): un manejador
 * vacío obliga al navegador a pasar cada carga por el service
 * worker y vuelve más lenta la navegación.
 */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
