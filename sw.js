// Zero-Tracking Offline Service Worker for Uyghur Key updates (PWA)
const SHELL_CACHE = 'uchur-shell-v1';
const API_CACHE = 'uchur-api-v1';
const SHELL_ASSETS = [
    '/',
    '/index.html',
    '/transparency.html',
    '/manifest.webmanifest',
    '/glossary.json'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(SHELL_CACHE)
            .then((cache) => cache.addAll(SHELL_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((k) => k !== SHELL_CACHE && k !== API_CACHE)
                    .map((k) => caches.delete(k))
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    // Network-first with offline cache fallback for /api/news
    if (url.pathname.startsWith('/api/news')) {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res.ok) {
                        const clone = res.clone();
                        caches.open(API_CACHE).then((cache) => cache.put(req, clone));
                    }
                    return res;
                })
                .catch(() => caches.match(req))
        );
        return;
    }

    // Stale-while-revalidate for app shell pages
    event.respondWith(
        caches.match(req).then((cached) => {
            const networkFetch = fetch(req)
                .then((res) => {
                    if (res.ok) {
                        const clone = res.clone();
                        caches.open(SHELL_CACHE).then((cache) => cache.put(req, clone));
                    }
                    return res;
                })
                .catch(() => cached);
            return cached || networkFetch;
        })
    );
});
