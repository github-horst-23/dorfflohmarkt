// Device authorization metadata only; never store access or refresh tokens here.
globalThis.DorfBadgeStorage={
 async read(){return this.run(false)},
 async write(value){return this.run(true,value)},
 run(write,value){return new Promise((resolve,reject)=>{
  const request=indexedDB.open('dorfflohmarkt-admin-badge',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('state');
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result,tx=db.transaction('state',write?'readwrite':'readonly'),store=tx.objectStore('state');const operation=write?store.put(value,'device'):store.get('device');let result;operation.onsuccess=()=>result=operation.result;tx.oncomplete=()=>{db.close();resolve(result)};tx.onerror=()=>{db.close();reject(tx.error)}};
 })}
};
