const CACHE = 'explore-south-v11';
const APP_SHELL = [
  './',
  './index.html',
  './language.html',
  './home.html',
  './places.html',
  './place.html',
  './offline.html',
  './manifest.json',
  './assets/css/style.css',
  './assets/js/config.js',
  './assets/js/app.js',
  './assets/js/places.js',
  './assets/js/place.js',
  './assets/js/home.js',
  './assets/lib/leaflet/leaflet.js',
  './assets/lib/leaflet/leaflet.css',
  './data/places.json',
  './data/translations.json',
  './assets/img/icon.svg',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/img/placeholder.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.allSettled(APP_SHELL.map((url) => cache.add(url))).then(() => self.skipWaiting())
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
          clients.forEach((client) => client.postMessage({ type: 'NEW_VERSION' }));
        })
      )
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache external API calls (weather etc.) - network only
  if (url.origin !== self.location.origin) {
    if (request.mode === 'navigate') {
      event.respondWith(fetch(request).catch(() => caches.match('./offline.html')));
    }
    return;
  }

  // Navigation requests: network-first, fall back to cache, then offline page
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((hit) => {
            if (hit) return hit;
            return caches.match('./offline.html');
          }).then((hit) => {
            if (hit) return hit;
            return new Response('<!doctype html><html><body><h1>Offline</h1><p>Explore South is currently unavailable. Check your connection and try again.</p></body></html>', { status: 503, headers: { 'Content-Type': 'text/html' } });
          })
        )
    );
    return;
  }

  // Everything else: stale-while-revalidate (show cache instantly, refresh in background)
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request).then((response) => {
        if (response && response.status === 200 && (request.url.includes('/data/') || /\.(png|svg|jpg|jpeg|webp|css|js)$/.test(request.url))) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
