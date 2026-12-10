const CACHE_NAME = 'dorfflohmarkt-v123';
importScripts('./badge-storage.js?release='+CACHE_NAME);
const APP_FILES = [
  './',
  './index.html',
  './style.css?update-notice=1',
  './app.js?update-notice=1',
  './app-updates.js',
  './admin-badge.js',
  './badge-storage.js',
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

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('dorfflohmarkt-') && key !== CACHE_NAME).map((key) => caches.delete(key))
    )).then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/supabase-config.js') || url.pathname.endsWith('/geocoding-config.js') || url.pathname.endsWith('/release.json') || url.pathname.endsWith('/sw.js')) return;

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

self.addEventListener('push',event=>event.waitUntil((async()=>{
 let payload;try{payload=event.data?.json()}catch{return}
 if(payload?.type!=='admin-count'||!Number.isSafeInteger(payload.count)||payload.count<0)return;
 const device=await DorfBadgeStorage.read().catch(()=>null);
 if(!device||device.id!==payload.deviceId)return;
 const active=payload.active===true&&Date.parse(device.expiresAt)>Date.now()&&Date.parse(payload.expiresAt)>Date.now();
 if(!active){await DorfBadgeStorage.write(null);try{await self.navigator.clearAppBadge?.()}catch{}for(const n of await self.registration.getNotifications?.({tag:'dorf-admin-tasks'})||[])n.close();return}
 try{if(payload.count>0)await self.navigator.setAppBadge?.(payload.count);else await self.navigator.clearAppBadge?.()}catch{}
 await self.registration.showNotification('Dorfflohmarkt · Admin',{
  body:payload.count?`${payload.count} offene Aufgaben im Adminbereich`:'Keine offenen Aufgaben im Adminbereich',
  tag:'dorf-admin-tasks',renotify:false,silent:true,icon:'./icon-192.png',badge:'./icon-192.png',data:{admin:true}
 });
 if(payload.count===0)for(const n of await self.registration.getNotifications?.({tag:'dorf-admin-tasks'})||[])n.close();
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();event.waitUntil((async()=>{
  const device=await DorfBadgeStorage.read().catch(()=>null),page=device&&Date.parse(device.expiresAt)>Date.now()?'#admin':'#karte';
  await self.clients.openWindow(new URL('./index.html'+page,self.location.href).href);
 })());
});
