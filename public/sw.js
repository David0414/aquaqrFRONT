// Service worker mínimo: permite instalar AGUA/24 como app en el celular.
// No guarda nada en caché; todo se pide siempre al servidor.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
