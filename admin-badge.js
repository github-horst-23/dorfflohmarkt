(()=>{
 let next=0,pending=Promise.resolve(),client=null,onCount=()=>{},authorized=false,refreshing=false;
 const status=()=>document.querySelector('#adminBadgeStatus');
 function sync({authenticated=false,count=null}={}){
  authorized=authenticated;const sequence=++next;
  pending=pending.catch(()=>{}).then(async()=>{
   if(sequence!==next)return;
   try{if(authenticated&&Number.isSafeInteger(count)&&count>0)await navigator.setAppBadge?.(count);else await navigator.clearAppBadge?.()}catch{}
  });return pending;
 }
 async function clear(){authorized=false;const cleared=sync();await Promise.all([DorfBadgeStorage.write(null).catch(()=>{}),cleared]);try{const reg=await navigator.serviceWorker?.getRegistration();for(const n of await reg?.getNotifications({tag:'dorf-admin-tasks'})||[])n.close()}catch{}}
 async function call(body){let timer;try{const {data,error}=await Promise.race([client.functions.invoke('admin-badges',{body}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TIMEOUT')),12000)})]);if(error||data?.error)throw Error(data?.error||'UNAVAILABLE');return data}finally{clearTimeout(timer)}}
 const supported=()=>('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window);
 async function save(subscription){
  const data=await call({action:'subscribe',subscription:subscription.toJSON()});
  const {data:{session}}=await client.auth.getSession();if(!authorized||!session)return;
  await DorfBadgeStorage.write({id:data.id,userId:session.user.id,expiresAt:data.expires_at});
  onCount(data.count);await sync({authenticated:true,count:data.count});
  document.querySelector('#disableAdminBadge').hidden=false;
  status().textContent='setAppBadge' in navigator?'Hintergrund-Badges aktiv. Der Zähler wird bei Änderungen per Push aktualisiert.':'Hintergrundhinweise aktiv. Dieses System steuert die Icon-Markierung; die genaue Aufgabenanzahl steht in der Benachrichtigung.';
 }
 async function refresh(){
  if(!authorized||!client||refreshing)return;refreshing=true;
  try{
   const data=await call({action:'status'});if(!authorized)return;
   onCount(data.count);await sync({authenticated:true,count:data.count});
   if(supported()&&Notification.permission==='granted'){
    const reg=await navigator.serviceWorker.getRegistration(),subscription=await reg?.pushManager.getSubscription();
    if(subscription)await save(subscription);
   }
  }catch{if(status())status().textContent='Hintergrund-Badges noch nicht eingerichtet oder Verbindung derzeit nicht verfügbar.'}
  finally{refreshing=false}
 }
 async function enable(){
  if(!authorized||!client)return;
  if(!supported()){status().textContent='Dieser Browser unterstützt keine Hintergrund-Badges. Auf dem iPhone die App zuerst zum Home-Bildschirm hinzufügen.';return}
  try{
   const permission=await Notification.requestPermission();if(permission!=='granted'){status().textContent='Benachrichtigungen wurden nicht erlaubt. Hintergrund-Badges bleiben aus.';return}
   const data=await call({action:'status'});if(!data.publicKey)throw Error('PUSH_NOT_CONFIGURED');
   const key=Uint8Array.from(atob(data.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
   const reg=await navigator.serviceWorker.ready;
   let subscription=await reg.pushManager.getSubscription();
   const existing=subscription?.options.applicationServerKey;
   if(existing&&Array.from(new Uint8Array(existing)).join(',')!==Array.from(key).join(',')){await subscription.unsubscribe();subscription=null}
   if(!subscription)subscription=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
   await save(subscription);
  }catch{status().textContent='Aktivierung fehlgeschlagen. Bitte SQL, Edge Function und VAPID-Schlüssel einrichten beziehungsweise prüfen.'}
 }
 async function disable(){
  await clear();
  const reg=await navigator.serviceWorker?.getRegistration(),subscription=await reg?.pushManager.getSubscription();
  if(subscription){try{if(client)await call({action:'remove',endpoint:subscription.endpoint})}catch{}await subscription.unsubscribe().catch(()=>{})}
  await clear();if(status())status().textContent='Hintergrund-Badges deaktiviert.';const button=document.querySelector('#disableAdminBadge');if(button)button.hidden=true;
 }
 function configure(options){client=options.client;onCount=options.onCount;
  const controls=document.createElement('div');controls.className='admin-badge-controls';controls.innerHTML='<button id="enableAdminBadge" class="secondary-button" type="button">Icon-Badges aktivieren</button><button id="disableAdminBadge" class="secondary-button" type="button" hidden>Icon-Badges deaktivieren</button><p id="adminBadgeStatus" role="status">Optional: Aufgabenzähler am App-Icon, auch bei geschlossener App. Benachrichtigungsfreigabe erforderlich.</p>';
  document.querySelector('#adminLogout')?.closest('.admin-toolbar')?.after(controls);
  document.querySelector('#enableAdminBadge')?.addEventListener('click',enable);document.querySelector('#disableAdminBadge')?.addEventListener('click',disable);
 }
 window.DorfAdminBadge={sync,clear,configure,refresh,disable};void sync();
 setInterval(()=>{if(document.visibilityState==='visible')void refresh()},60000);
 window.addEventListener('online',()=>void refresh());window.addEventListener('pageshow',()=>void refresh());document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh()});
})();
