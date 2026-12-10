// Service worker — רשת קודם, מטמון רק כשאין אינטרנט (עדכונים מגיעים מיד)
const CACHE = 'ecl-v10';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'pages.js', 'formkit.js', 'config.js', 'songs.html', 'manifest.webmanifest', 'icons/icon.svg', 'assets/logo-navy.png', 'assets/wordmark-white.png', 'assets/waves-side.jpg', 'assets/waves-top.jpg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(new Request(e.request, { cache: 'no-cache' }))
    .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
