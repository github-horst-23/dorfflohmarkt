const CACHE_NAME = 'dorfflohmarkt-v139';
const APP_FILES = [
  './',
  './index.html',
  './style.css?update-notice=1',
  './app.js?update-notice=1',
  './neu.css',
  './neu.js',
  './neu-vorab.js',
  './gabarito.woff2',
  './app-updates.js',
  './leaflet.css',
  './leaflet.js',
  './supabase-js.js',
  './dm-sans.woff2',
  './manrope.woff2',
  './routing-client.js',
  './stand-edit.js',
  './stand-photos.js',
  './photo-crop.mjs',
  './supabase-config.js',
  './geocoding-config.js',
  './geocoding-client.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './marker.png',
  './marker-favorite.svg',
  './marker-food.svg',
  './ovd-logo.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const manifestResponse=await fetch(new URL('./release.json?install='+CACHE_NAME,self.location.href),{cache:'no-store'});
    if(!manifestResponse.ok)throw new Error('Release manifest unavailable');
    const release=await manifestResponse.json();
    if(release.version!==CACHE_NAME)throw new Error('Deployment incomplete');
    const responses=[];
    for(const path of APP_FILES){
      const url=new URL(path,self.location.href),file=url.pathname.endsWith('/')?'index.html':url.pathname.split('/').pop();
      const networkURL=new URL(url);networkURL.searchParams.set('__release',CACHE_NAME);
      const response=await fetch(new Request(networkURL,{cache:'no-store'}));
      if(!response.ok)throw new Error('Asset unavailable: '+file);
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
      if(digest!==release.files[file])throw new Error('Asset mismatch: '+file);
      responses.push([url,response]);
    }
    const cache=await caches.open(CACHE_NAME);
    for(const [url,response] of responses)await cache.put(url,response);
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_APP_UPDATE') event.waitUntil(self.skipWaiting());
});

// One-time removal of any device state left by the withdrawn icon-badge experiment.
async function removeWithdrawnDeviceState(){
  try{await self.navigator?.clearAppBadge?.()}catch{}
  try{const subscription=await self.registration?.pushManager?.getSubscription();await subscription?.unsubscribe()}catch{}
  try{for(const notification of await self.registration?.getNotifications?.({tag:'dorf-admin-tasks'})||[])notification.close()}catch{}
  if(typeof indexedDB!=='undefined')await new Promise(resolve=>{const request=indexedDB.deleteDatabase('dorfflohmarkt-admin-badge');request.onsuccess=request.onerror=request.onblocked=()=>resolve()});
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('dorfflohmarkt-') && key !== CACHE_NAME).map((key) => caches.delete(key))
    )).then(removeWithdrawnDeviceState).then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/supabase-config.js') || url.pathname.endsWith('/geocoding-config.js')) {
    if (url.pathname.startsWith(new URL('./', self.location.href).pathname)) event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const saved = await cache.match(request);
      if (!saved) return fetch(request);
      return Promise.race([fetch(request).then(response => response.ok ? response : saved).catch(() => saved), new Promise(resolve => setTimeout(resolve, 3000, saved))]);
    }));
    return;
  }
  if (url.pathname.endsWith('/release.json') || url.pathname.endsWith('/sw.js')) return;

  if (request.mode === 'navigate') {
    const rootPath = new URL('./', self.location.href).pathname;
    if (url.pathname !== rootPath && url.pathname !== rootPath + 'index.html') return;
    // Keep HTML and scripts from the same installed release while an update waits.
    event.respondWith(caches.open(CACHE_NAME).then(async cache =>
      (await cache.match('./index.html')) || fetch(request)));
    return;
  }

  const assetPaths=new Set(APP_FILES.map(path=>new URL(path,self.location.href).pathname));
  if(!assetPaths.has(url.pathname))return;
  event.respondWith(caches.open(CACHE_NAME).then(cache=>cache.match(request)).then(cached=>cached||fetch(request)));
});

