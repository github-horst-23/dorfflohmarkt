// Last worker for /neu/: it answers nothing itself, so the next page load reaches the redirect to the app.
const CACHE_NAME = 'flohmarkt-neu-v9';
self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_APP_UPDATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('flohmarkt-neu-')).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
