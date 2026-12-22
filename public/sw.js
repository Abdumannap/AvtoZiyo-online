/**
 * AvtoZiyo Online - Service Worker
 * Provides offline support and caching
 */
const CACHE_NAME = 'avtoziyo-v1';
const STATIC_ASSETS = [
    '/',
    '/student/',
    '/teacher/',
    '/admin/',
    '/assets/style.css',
    '/assets/app-online.js',
    '/assets/AvtoZiyo.png',
    '/manifest.json'
];

// Install - cache static assets
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[SW] Caching static assets');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => self.skipWaiting())
    );
});

// Activate - clean old caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => name !== CACHE_NAME)
                        .map((name) => caches.delete(name))
                );
            })
            .then(() => self.clients.claim())
    );
});

// Fetch - network first, fallback to cache
self.addEventListener('fetch', (event) => {
    // Skip non-GET requests
    if (event.request.method !== 'GET') return;

    // Skip API requests - always go to network
    if (event.request.url.includes('/api/')) {
        event.respondWith(networkFirst(event.request));
        return;
    }

    // For HTML pages - network first, fallback to cache
    if (event.request.headers.get('accept')?.includes('text/html')) {
        event.respondWith(networkFirst(event.request));
        return;
    }

    // For assets - cache first
    event.respondWith(cacheFirst(event.request));
});

// Network first strategy
async function networkFirst(request) {
    try {
        const response = await fetch(request);
        if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone());
        }
        return response;
    } catch (error) {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
}

// Cache first strategy
async function cacheFirst(request) {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
        const response = await fetch(request);
        if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone());
        }
        return response;
    } catch (error) {
        return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
}

// Background sync for quiz answers (when online)
self.addEventListener('sync', (event) => {
    if (event.tag === 'quiz-answers') {
        event.waitUntil(syncQuizAnswers());
    }
});

async function syncQuizAnswers() {
    // Get pending answers from IndexedDB and send to server
    // This would be implemented with IndexedDB
    console.log('[SW] Syncing quiz answers...');
}

// Push notifications (future)
self.addEventListener('push', (event) => {
    if (event.data) {
        const data = event.data.json();
        const options = {
            body: data.body,
            icon: '/assets/AvtoZiyo.png',
            badge: '/assets/AvtoZiyo.png',
            vibrate: [100, 50, 100],
            data: data.url,
            actions: [
                { action: 'open', title: 'Ochish' },
                { action: 'close', title: 'Yopish' }
            ]
        };
        event.waitUntil(
            self.registration.showNotification(data.title, options)
        );
    }
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    if (event.action === 'open' && event.notification.data) {
        event.waitUntil(clients.openWindow(event.notification.data));
    }
});