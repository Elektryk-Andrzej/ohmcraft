// The game has moved to ../breadboards/. This worker removes the old copy and then itself.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.delete('ohmcraft').then(() => self.registration.unregister())));
