const CACHE = 'tienda-stock-publico-v4';
const PUBLICAS = ['/', '/login', '/registro', '/recuperar', '/manifest.json', '/icon-192.png', '/icon-512.png'];

function esPrivada(ruta) {
  return (
    ruta.startsWith('/app') ||
    ruta.startsWith('/onboarding') ||
    ruta.startsWith('/api') ||
    ruta.startsWith('/auth') ||
    ruta.startsWith('/rest/') ||
    ruta.startsWith('/storage/')
  );
}

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(PUBLICAS.map((ruta) => cache.add(ruta).catch(() => undefined))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((clave) => clave !== CACHE).map((clave) => caches.delete(clave))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next')) return;
  if (url.pathname.startsWith('/tienda')) return;
  if (esPrivada(url.pathname)) return;
  if (pedido.headers.get('authorization')) return;

  evento.respondWith(
    fetch(pedido)
      .then((respuesta) => {
        const privada = respuesta.headers.get('set-cookie') || respuesta.headers.get('authorization');
        if (respuesta.ok && !privada) {
          const copia = respuesta.clone();
          caches.open(CACHE).then((cache) => cache.put(pedido, copia));
        }
        return respuesta;
      })
      .catch(() => caches.match(pedido))
  );
});
