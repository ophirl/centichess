// Keeps the site fresh on hosts (like GitHub Pages) that let browsers reuse old files for
// up to 10 minutes. Same-site GET requests always ask the server whether the file changed
// (a cheap "304 not modified" when it did not). If the network is down, the last copy is used.

const CACHE = 'centichess-files-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    if (req.headers.has('range')) return;
    event.respondWith((async () => {
        try {
            const fresh = await fetch(req, { cache: 'no-cache' });
            if (fresh.ok && fresh.status === 200 && fresh.type === 'basic') {
                const copy = fresh.clone();
                caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
            }
            return fresh;
        } catch (err) {
            const hit = await caches.match(req);
            if (hit) return hit;
            throw err;
        }
    })());
});
