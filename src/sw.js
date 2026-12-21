// Retro Garage — Service Worker: la app sin internet + notificaciones push.

// ── App sin internet ────────────────────────────────────────────────
// precache-manifest.json (lo genera scripts/precache-manifest.js en cada build)
// lista los archivos de la app con un hash. Se guardan todos para que la app
// abra sin conexión; en cada visita se bajan solo los que cambiaron.
// Supabase (otro dominio) nunca pasa por aquí: los datos los guarda la app.
const APP_CACHE = 'rg-app';
const RUNTIME_CACHE = 'rg-runtime';   // fuentes y fotos del menú
const scoped = (url) => new URL(url, self.registration.scope).href;
const MANIFEST_KEY = scoped('__precache-manifest');   // lo último que se guardó completo

async function precache() {
  let manifest;
  try {
    const res = await fetch(scoped('precache-manifest.json'), { cache: 'no-store' });
    if (!res.ok) return;              // ng serve: no hay manifiesto, no se guarda nada
    manifest = await res.json();
  } catch {
    return;                           // sin internet: queda lo que ya estaba guardado
  }
  const cache = await caches.open(APP_CACHE);
  const prevRes = await cache.match(MANIFEST_KEY);
  const prev = new Map(((prevRes && (await prevRes.json()).files) || []).map(f => [f.url, f.rev]));
  const wanted = new Set(manifest.files.map(f => scoped(f.url)));

  let complete = true;
  for (const f of manifest.files) {
    const url = scoped(f.url);
    if (prev.get(f.url) === f.rev && (await cache.match(url))) continue;
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) await cache.put(url, res); else complete = false;
    } catch {
      complete = false;
    }
  }
  // Borra lo de builds anteriores
  for (const req of await cache.keys()) {
    if (req.url !== MANIFEST_KEY && !wanted.has(req.url)) await cache.delete(req);
  }
  // Si algo no bajó, no se guarda el manifiesto: se reintenta en la próxima visita.
  if (complete) await cache.put(MANIFEST_KEY, new Response(JSON.stringify(manifest)));
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));
// La app (web) lo pide al abrir y al volver la conexión: guarda la app y trae lo de un deploy nuevo.
self.addEventListener('message', (e) => {
  if (e.data === 'precache') e.waitUntil(precache());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Archivos de fuentes (gstatic, nunca cambian): lo guardado, sin volver a bajarlo.
  // CSS de fuentes y fotos públicas de Supabase (menú): lo guardado primero,
  // y se actualiza por detrás.
  const isFontFile = url.hostname === 'fonts.gstatic.com';
  const isPublicImage = url.hostname.endsWith('.supabase.co') && url.pathname.includes('/storage/v1/object/public/');
  if (isFontFile || isPublicImage || url.hostname === 'fonts.googleapis.com') {
    event.respondWith(caches.open(RUNTIME_CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit && isFontFile) return hit;
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; })
        .catch(() => hit || Response.error());
      return hit || net;
    }));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Pantallas (index.html): red primero; sin internet, la app guardada.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () =>
      (await (await caches.open(APP_CACHE)).match(scoped('index.html'))) || Response.error()));
    return;
  }

  // Archivos de la app: si está guardado se usa (tienen hash en el nombre);
  // si no, red. Lo que no está en el manifiesto no se guarda.
  event.respondWith(caches.open(APP_CACHE).then(c => c.match(req)).then(hit => hit || fetch(req)));
});

// ── Notificaciones push ─────────────────────────────────────────────

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data;
  try { data = event.data.json(); }
  catch { data = { title: 'Retro Garage', body: event.data.text() }; }

  event.waitUntil(
    self.registration.showNotification(data.title ?? '¡Nuevo Pedido!', {
      body: data.body ?? '',
      icon: 'assets/icon-192.png',
      badge: 'assets/favicon-64.png',
      vibrate: [200, 100, 200, 100, 200],
      requireInteraction: true,
      tag: data.orderId ?? 'order-' + Date.now(),
      renotify: true,
      data: { url: data.url ?? 'kitchen' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Rutas relativas al scope del SW, para que funcione bajo un subpath (GitHub Pages).
  const path = (event.notification.data?.url ?? 'kitchen').replace(/^\//, '');
  const target = new URL(path, self.registration.scope);

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find(c => new URL(c.url).pathname.startsWith(target.pathname));
      return open ? open.focus() : clients.openWindow(target.href);
    })
  );
});
