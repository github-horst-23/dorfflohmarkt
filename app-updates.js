(()=>{const $=selector=>document.querySelector(selector);const closeDrawer=()=>{document.querySelector('#closeMenu')?.click()};
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const banner=$('#appUpdateNotice'),applyButton=$('#applyAppUpdate'),updateNav=$('#openAppUpdate');
  let registration=null,registeredRelease=null,hadController=Boolean(navigator.serviceWorker.controller?.scriptURL.startsWith(new URL('./',location.href).href));
  let applyRequested=false,reloading=false,controllerChanged=false,dismissedWorker=null,dismissedActive=false,lastCheckAt=0,checking=false,releaseMismatch=false;
  const reloadApp=()=>{if(!reloading){reloading=true;location.reload()}};
  function showAvailableUpdate(){
    const waiting=registration?.active&&registration.waiting;
    updateNav.hidden=!(waiting||controllerChanged||releaseMismatch);
    updateNav.disabled=applyRequested;
    if(applyRequested)return;
    if((waiting&&waiting!==dismissedWorker)||((controllerChanged||releaseMismatch)&&!dismissedActive)){
      banner.hidden=false;applyButton.disabled=false;applyButton.textContent='Jetzt aktualisieren';
    }
  }
  updateNav.addEventListener('click',()=>{
    dismissedWorker=null;dismissedActive=false;
    closeDrawer();showAvailableUpdate();
    if(!banner.hidden)applyButton.focus({preventScroll:true});
  });
  $('#deferAppUpdate').addEventListener('click',()=>{
    dismissedWorker=registration?.waiting;dismissedActive=controllerChanged;banner.hidden=true;
  });
  applyButton.addEventListener('click',async()=>{
    if(applyRequested)return;
    if(controllerChanged){reloadApp();return}
    const waiting=registration?.waiting;
    if(!waiting){await checkForAppUpdate({remind:true,force:true});showAvailableUpdate();if(!registration?.waiting)$('#appUpdateNotice p').textContent='Die neue Version ist noch nicht vollständig geladen. Bitte kurz warten und erneut versuchen.';return}
    applyRequested=true;applyButton.disabled=true;applyButton.textContent='Wird aktualisiert …';
    waiting.postMessage({type:'ACTIVATE_APP_UPDATE'});
    setTimeout(()=>{
      if(!reloading){applyRequested=false;showAvailableUpdate();applyButton.textContent='Erneut aktualisieren'}
    },15000);
  });
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    const wasControlled=hadController;hadController=true;
    if(!wasControlled)return; // First installation is not an available update.
    if(applyRequested)reloadApp();
    else{controllerChanged=true;showAvailableUpdate()} // Another tab accepted the update.
  });
  async function updateWorker(){let timer;try{await Promise.race([registration.update(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('UPDATE_TIMEOUT')),15000)})])}finally{clearTimeout(timer)}}
  async function checkForAppUpdate({remind=false,force=false}={}){
    if(remind){dismissedWorker=null;dismissedActive=false}
    showAvailableUpdate();
    if(!registration||checking||navigator.onLine===false||document.visibilityState==='hidden'||(!force&&Date.now()-lastCheckAt<60000))return;
    checking=true;lastCheckAt=Date.now();
    try{
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
      try{const response=await fetch('./release.json?check='+Date.now(),{cache:'no-store',signal:controller.signal});if(response.ok){const release=await response.json();releaseMismatch=typeof release.version==='string'&&release.version!==document.documentElement.dataset.appVersion;if(/^dorfflohmarkt-v[0-9]+$/.test(release.version)&&release.version!==registeredRelease)await attachRegistration(release.version)}}finally{clearTimeout(timeout)}
      await updateWorker();showAvailableUpdate()
    }
    catch{try{await updateWorker()}catch{}showAvailableUpdate();console.warn('App-Updateprüfung derzeit nicht verfügbar.')}
    finally{checking=false}
  }
  function watchInstallingWorker(worker){
    if(!worker)return;
    worker.addEventListener('statechange',()=>{
      if(worker.state==='installed')setTimeout(showAvailableUpdate,0);
    });
  }
  async function attachRegistration(release){
    registration=await navigator.serviceWorker.register('./sw.js?release='+encodeURIComponent(release||'current'),{scope:'./',updateViaCache:'none'});
    registeredRelease=release;
    registration.addEventListener('updatefound',()=>watchInstallingWorker(registration.installing));
    watchInstallingWorker(registration.installing);showAvailableUpdate();
  }
  async function registerAppWorker(){
    try{await attachRegistration(document.documentElement.dataset.appVersion);await checkForAppUpdate()}
    catch{console.warn('App-Updateprüfung derzeit nicht verfügbar.')}
  }
  // This script is placed after the update controls and before external dependencies.
  // Start immediately: a slow CDN must not delay the update/recovery path.
  void registerAppWorker();
  window.addEventListener('online',()=>{lastCheckAt=0;checkForAppUpdate({remind:true})});
  window.addEventListener('pageshow',()=>checkForAppUpdate({remind:true}));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkForAppUpdate({remind:true})});
  setInterval(checkForAppUpdate,60000);
}

})();
