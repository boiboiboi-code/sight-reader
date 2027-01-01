const V = 'sr-1', FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'vendor/vexflow.js', 'icons/icon-180.png', 'icons/icon-192.png', ...['app', 'audio', 'judge', 'levels', 'listener', 'model', 'music', 'render', 'store', 'tunes', 'worklet'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
