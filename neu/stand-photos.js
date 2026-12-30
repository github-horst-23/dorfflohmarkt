import {drawPhotoCrop,encodePhotoCrop} from './photo-crop.mjs';
const photoPanel=document.createElement('details');photoPanel.className='admin-manual-entry stand-photo-panel';photoPanel.hidden=true;
photoPanel.innerHTML=`<summary>Foto meines Standes hochladen <span class="photo-day-badge">Heute am Flohmarkttag</span></summary><p>Am Flohmarkttag kannst du ein Foto deines Standes aufnehmen oder auswählen. Es erscheint erst nach Freigabe durch das Organisationsteam. Auch ein Ersatzfoto muss erneut freigegeben werden.</p><p id="photoDayStatus" role="status">Uploadzeit wird geprüft …</p>
<form id="standPhotoForm"><label>Anmeldenummer (8 Ziffern)<input name="registrationId" placeholder="z. B. 01234567" required autocomplete="off" maxlength="36"></label><label>Persönliche Lösch-/Abmeldephrase<input placeholder="z. B. ahorn-wolke-garten-fuchs" name="phrase" type="password" required autocomplete="off" maxlength="500"></label><div class="photo-pickers"><label>Foto auswählen<input type="file" id="chooseStandPhoto" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"></label><label>Foto aufnehmen<input type="file" id="captureStandPhoto" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment"></label></div>
<div id="photoCropEditor" hidden><p>Wähle den Bildausschnitt. Bitte zeige nur deinen Stand, ohne erkennbare Personen.</p><canvas id="photoCropPreview" width="1280" height="960" role="img" aria-label="Vorschau des ausgewählten Bildausschnitts"></canvas><label>Vergrößern<input id="photoCropZoom" type="range" min="1" max="3" step="0.05" value="1"></label><label>Ausschnitt links / rechts<input id="photoCropX" type="range" min="0" max="100" value="50"></label><label>Ausschnitt oben / unten<input id="photoCropY" type="range" min="0" max="100" value="50"></label></div>
<label class="consent"><input name="permission" type="checkbox" required><span>Das Foto zeigt meinen Stand und ich darf es veröffentlichen. <small class="required-note">Pflichtfeld</small></span></label>
<button id="submitStandPhoto" class="primary-button" type="submit" disabled>Foto zur Freigabe hochladen</button><button id="cancelStandPhoto" class="secondary-button" type="button">Eingaben verwerfen</button><p id="standPhotoStatus" role="status"></p><p>Ein veröffentlichtes Foto pro Stand, höchstens fünf Uploadversuche am Flohmarkttag. Die Bilder werden am Folgetag nach dem Flohmarkt entfernt.</p></form>`;
$('#page-anmeldung .form-shell').append(photoPanel);
const photoForm=$('#standPhotoForm'),photoStatus=$('#standPhotoStatus'),photoCanvas=$('#photoCropPreview');
let photoImage=null,photoOpen=false,photoBusy=false,photoSequence=0,publicPhotoIds=new Set(),adminPhotoSequence=0,photoAvailabilitySequence=0;
function photoError(code){
 return ({PHRASE_INVALID:'Anmeldenummer und Phrase passen nicht zusammen, der Stand ist noch nicht veröffentlicht oder die Prüfung ist vorübergehend gesperrt. Nach mehreren Fehlversuchen bitte 15 Minuten warten.',PHOTO_DAY_CLOSED:'Fotos können nur am eingestellten Flohmarkttag hochgeladen werden.',APP_INACTIVE:'Die App ist derzeit pausiert.',PHOTO_PENDING:'Für diesen Stand liegt bereits ein Foto zur Freigabe vor. Bitte warte auf die Entscheidung.',RATE_LIMIT:'Die fünf Uploadversuche für diesen Flohmarkttag sind aufgebraucht.',FILE_TOO_LARGE:'Das Foto konnte nicht ausreichend verkleinert werden. Bitte wähle ein kleineres Foto.',INVALID_IMAGE:'Das Bildformat konnte nicht verarbeitet werden. Bitte verwende ein JPEG-, PNG- oder WebP-Foto.',IMAGE_DIMENSIONS:'Der Bildausschnitt ist zu groß. Bitte wähle das Foto erneut.',ADMIN_REQUIRED:'Keine Adminberechtigung oder Sitzung abgelaufen. Bitte erneut anmelden.',STAND_MISSING:'Der Stand wurde inzwischen entfernt. Das Foto kann nicht freigegeben werden.',UPLOAD_EXPIRED:'Der Upload konnte nicht abgeschlossen werden. Bitte erneut versuchen.',NO_PHOTO:'Für diesen Stand ist gerade kein freigegebenes Foto verfügbar.'})[code]||'Die Fotofunktion ist gerade nicht erreichbar oder noch nicht eingerichtet. Bitte später erneut versuchen.';
}
async function photoCall(body,admin=false){
 const client=admin?supabaseClient:publicStandClient;if(!client)throw new Error('UNAVAILABLE');
 const {data,error}=await client.functions.invoke('stand-photos',{body});
 if(error){let code='UNAVAILABLE';try{code=(await error.context?.json())?.error||code}catch{}throw new Error(code)}
 if(data?.error)throw new Error(data.error);return data;
}
function updatePhotoSubmit(){const button=$('#submitStandPhoto');button.disabled=photoBusy||!photoOpen||!photoImage;button.textContent=photoBusy?'Foto wird verarbeitet und hochgeladen …':'Foto zur Freigabe hochladen'}
function applyPhotoAvailability(open){
 photoOpen=open===true;const wasVisible=!photoPanel.hidden;
 photoPanel.hidden=!photoOpen;photoPanel.classList.toggle('photo-day-active',photoOpen);
 if(!photoOpen&&wasVisible){photoPanel.open=false;clearPhotoForm();photoStatus.textContent=''}
 updatePhotoSubmit();
}
async function loadPhotoAvailability(){
 const sequence=++photoAvailabilitySequence;
 if(!publicStandClient){applyPhotoAvailability(false);return}
 try{
  const {data,error}=await publicStandClient.rpc('stand_photo_availability');
  if(sequence!==photoAvailabilitySequence)return;
  if(error||!data)throw Error();
  applyPhotoAvailability(data.open===true);
  $('#photoDayStatus').textContent=photoOpen?'Heute ist Flohmarkttag. Foto-Uploads sind geöffnet.':'Foto-Uploads sind nur am Flohmarkttag bei aktiver App möglich.';
 }catch{
  if(sequence!==photoAvailabilitySequence)return;
  applyPhotoAvailability(false);$('#photoDayStatus').textContent='Die Foto-Uploadzeit konnte nicht geladen werden. Die Fotofunktion ist möglicherweise noch nicht eingerichtet.';
 }
}
function clearPhotoForm(){photoSequence++;photoImage?.close?.();photoImage=null;photoBusy=false;photoForm.reset();$('#photoCropEditor').hidden=true;photoCanvas.getContext('2d')?.clearRect(0,0,photoCanvas.width,photoCanvas.height);updatePhotoSubmit()}
function drawCurrentPhoto(){if(photoImage)drawPhotoCrop(photoCanvas,photoImage,$('#photoCropZoom').value,$('#photoCropX').value,$('#photoCropY').value)}
async function selectPhoto(file){
 if(!file)return;
 const sequence=++photoSequence;
 if(!['image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(file.type)||file.size>12*1024*1024){photoStatus.textContent='Bitte wähle eine Bilddatei bis 12 MB.';return}
 photoStatus.textContent='Foto wird für die Vorschau geladen …';
 try{
  let image;
  try{image=await createImageBitmap(file,{imageOrientation:'from-image'})}
  catch{const url=URL.createObjectURL(file);try{const fallback=new Image();fallback.src=url;await fallback.decode();image=fallback}finally{URL.revokeObjectURL(url)}}
  if(sequence!==photoSequence){image.close?.();return}
  photoImage?.close?.();photoImage=image;
  $('#photoCropZoom').value='1';$('#photoCropX').value='50';$('#photoCropY').value='50';$('#photoCropEditor').hidden=false;
  drawCurrentPhoto();photoStatus.textContent='Prüfe die Vorschau und passe den Ausschnitt bei Bedarf an.';updatePhotoSubmit();
 }catch{if(sequence===photoSequence)photoStatus.textContent='Dieses Bild kann dein Browser nicht öffnen. Bitte wähle ein JPEG-, PNG- oder WebP-Foto.'}
}
for(const id of ['chooseStandPhoto','captureStandPhoto'])$('#'+id).addEventListener('change',event=>void selectPhoto(event.target.files?.[0]));
for(const id of ['photoCropZoom','photoCropX','photoCropY'])$('#'+id).addEventListener('input',drawCurrentPhoto);
$('#cancelStandPhoto').addEventListener('click',()=>{clearPhotoForm();photoStatus.textContent='Eingaben verworfen.'});
photoPanel.addEventListener('toggle',()=>{if(photoPanel.open)void loadPhotoAvailability();else{clearPhotoForm();photoStatus.textContent=''}});
window.addEventListener('hashchange',()=>{if(location.hash!=='#anmeldung'){clearPhotoForm();photoStatus.textContent=''}});
window.addEventListener('pagehide',clearPhotoForm);
photoForm.addEventListener('submit',async event=>{
 event.preventDefault();if(photoBusy||!photoImage||!photoForm.reportValidity())return;
 const access=new FormData(photoForm),id=String(access.get('registrationId')||'').trim(),phrase=String(access.get('phrase')||'').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
 if(!/^(?:[0-9]{8}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id)){photoStatus.textContent='Bitte die vollständige Anmeldenummer aus deiner Bestätigung eingeben.';return}
 photoBusy=true;updatePhotoSubmit();const sequence=photoSequence;
 try{
  await loadPhotoAvailability();if(sequence!==photoSequence)return;if(!photoOpen)throw new Error('PHOTO_DAY_CLOSED');
  const blob=await encodePhotoCrop(photoImage,$('#photoCropZoom').value,$('#photoCropX').value,$('#photoCropY').value);
  if(sequence!==photoSequence)return;
  const body=new FormData();body.set('registrationId',id);body.set('phrase',phrase);body.set('photo',blob,'standfoto.jpg');
  await photoCall(body);if(sequence!==photoSequence)return;
  clearPhotoForm();photoStatus.textContent='Dein Foto wurde zur Prüfung hochgeladen. Erst nach Adminfreigabe wird es in den Standdetails angezeigt.';
 }catch(error){if(sequence===photoSequence)photoStatus.textContent=photoError(error.message)}
 finally{if(sequence===photoSequence){photoBusy=false;updatePhotoSubmit()}}
});

const photoDialog=document.createElement('dialog');photoDialog.className='stand-photo-dialog';photoDialog.id='standPhotoDialog';photoDialog.setAttribute('aria-labelledby','standPhotoTitle');photoDialog.innerHTML='<button class="secondary-button" id="closeStandPhoto" type="button" autofocus>Schließen</button><h2 id="standPhotoTitle">Standfoto</h2><p id="viewStandPhotoStatus" role="status"></p><img id="viewStandPhotoImage" alt="Freigegebenes Foto des Verkaufsstandes" hidden>';
document.body.append(photoDialog);
let photoViewSequence=0;
function clearPhotoViewer(){photoViewSequence++;$('#viewStandPhotoImage').removeAttribute('src');$('#viewStandPhotoImage').hidden=true}
$('#closeStandPhoto').addEventListener('click',()=>photoDialog.close());photoDialog.addEventListener('close',clearPhotoViewer);
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-stand-photo]');if(!button)return;
 const id=button.dataset.standPhoto;clearPhotoViewer();const current=photoViewSequence;
 $('#standPhotoTitle').textContent=streetAddress(stands.find(stand=>stand.id===id)?.address||'Standfoto');$('#viewStandPhotoStatus').textContent='Foto wird geladen …';photoDialog.showModal();
 try{const result=await photoCall({action:'view',stand_id:id});if(current!==photoViewSequence||!photoDialog.open)return;const img=$('#viewStandPhotoImage');img.onload=()=>{if(current===photoViewSequence)$('#viewStandPhotoStatus').textContent=''};img.onerror=()=>{if(current===photoViewSequence)$('#viewStandPhotoStatus').textContent='Das Foto konnte nicht geladen werden. Bitte erneut öffnen.'};img.src=result.url;img.hidden=false}
 catch(error){if(current===photoViewSequence)$('#viewStandPhotoStatus').textContent=photoError(error.message)}
});
async function loadPublicPhotoIds(){
 if(!publicStandClient)return;
 try{const {data,error}=await publicStandClient.rpc('public_stand_photo_ids');if(error)throw error;const next=new Set((data||[]).filter(id=>typeof id==='string'));const changed=next.size!==publicPhotoIds.size||[...next].some(id=>!publicPhotoIds.has(id));publicPhotoIds=next;if(changed)renderStands()}
 catch{/* Existing photos are still checked server-side every time a visitor opens one. */}
}
async function loadAdminPhotos(){
 if(!supabaseClient||adminDashboard.hidden)return;
 const version=adminSessionVersion,sequence=++adminPhotoSequence,host=$('#adminStandPhotos');
 try{
  const result=await photoCall({action:'admin-list'},true);if(version!==adminSessionVersion||sequence!==adminPhotoSequence||adminDashboard.hidden)return;
  $('#standPhotoCount').textContent=String(result.total);updateAdminTodoCount();
  host.innerHTML=result.requests.map(row=>`<article class="admin-application"><h3>${escapeHtml(row.address)}</h3><img class="admin-stand-photo" src="${escapeHtml(row.url)}" alt="Zur Freigabe eingereichtes Standfoto" loading="lazy"><p>Bitte prüfen: eigener Stand, keine erkennbaren Personen, passender Inhalt.</p><div class="admin-actions"><button class="primary-button" type="button" data-photo-approve="${escapeHtml(row.id)}">Foto freigeben</button><button class="secondary-button" type="button" data-photo-reject="${escapeHtml(row.id)}">Ablehnen</button></div><p role="status"></p></article>`).join('')||'Keine offenen Standfotos.';
  if(result.total>result.requests.length)host.insertAdjacentHTML('beforeend',`<p>${result.requests.length} von ${result.total} Fotos werden angezeigt. Nach der Prüfung folgen die nächsten.</p>`);
  host.querySelectorAll('button').forEach(button=>button.addEventListener('click',async()=>{
   if(version!==adminSessionVersion||adminDashboard.hidden)return;
   const approve=Boolean(button.dataset.photoApprove),article=button.closest('article'),status=article.querySelector('[role="status"]');
   if(!confirm(approve?'Dieses Foto veröffentlichen und ein bisheriges Standfoto ersetzen?':'Dieses Foto ablehnen?'))return;
   article.querySelectorAll('button').forEach(node=>node.disabled=true);
   try{
    const result=await photoCall({action:'admin-moderate',id:button.dataset.photoApprove||button.dataset.photoReject,approve},true);
    if(version!==adminSessionVersion||adminDashboard.hidden)return;
    if(!result.ok){status.textContent='Dieses Foto wurde bereits bearbeitet. Bitte die Liste neu laden.';return}
    await Promise.allSettled([loadAdminPhotos(),loadPublicPhotoIds(),loadAuditLog()]);
   }catch(error){if(version===adminSessionVersion&&!adminDashboard.hidden)status.textContent=photoError(error.message)}
   finally{if(version===adminSessionVersion&&!adminDashboard.hidden)article.querySelectorAll('button').forEach(node=>node.disabled=false)}
  }));
 }catch(error){if(version===adminSessionVersion&&sequence===adminPhotoSequence&&!adminDashboard.hidden){$('#standPhotoCount').textContent='–';host.textContent=photoError(error.message);updateAdminTodoCount()}}
}
window.DorfStandPhotos={button:id=>publicPhotoIds.has(id)?`<button class="secondary-button stand-photo-open" type="button" data-stand-photo="${escapeHtml(id)}">Standfoto ansehen</button>`:'',loadAdmin:loadAdminPhotos};
$('#reloadStandPhotos').addEventListener('click',()=>void loadAdminPhotos());
void loadPhotoAvailability();void loadPublicPhotoIds();if(!adminDashboard.hidden)void loadAdminPhotos();
window.addEventListener('focus',()=>void loadPhotoAvailability());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void loadPhotoAvailability()});
window.addEventListener('hashchange',()=>{if(location.hash==='#anmeldung')void loadPhotoAvailability()});
setInterval(()=>{if(document.visibilityState==='visible')void loadPhotoAvailability()},60*1000);
setInterval(()=>{if(document.visibilityState==='visible'){void loadPublicPhotoIds();if(!adminDashboard.hidden)void loadAdminPhotos()}},SUPABASE_REFRESH_INTERVAL);
