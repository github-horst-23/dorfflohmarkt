// Standbetreiber reichen ausschließlich öffentliche Standfelder zur Prüfung ein.
const standEditPanel=document.createElement('details');
standEditPanel.className='admin-manual-entry stand-edit-panel';
standEditPanel.innerHTML=`<summary>Meinen Stand bearbeiten</summary><p>Mit deiner Anmeldenummer und persönlichen Lösch-/Abmeldephrase kannst du Änderungen beantragen. Jede Anpassung muss vom Organisationsteam freigegeben werden. Bis dahin bleibt dein bisheriger Stand veröffentlicht. Hier kannst du am Flohmarkttag auch ein Standfoto einreichen.</p>
<form id="standEditAccess"><label>Anmeldenummer<input name="registrationId" required autocomplete="off" maxlength="36"></label><label>Persönliche Lösch-/Abmeldephrase<input name="phrase" type="password" required autocomplete="off" maxlength="500"></label><button class="primary-button" type="submit">Stand zum Bearbeiten laden</button></form><p id="standEditStatus" role="status"></p>
<form id="standEditForm" hidden><label>Straße und Hausnummer <small class="required-note">Pflichtfeld</small><input name="address" required maxlength="90"></label><div id="standEditCategories"></div><fieldset><legend>Verpflegung anbieten?</legend><label><input type="radio" name="foodAvailable" value="Ja" required> Ja</label><label><input type="radio" name="foodAvailable" value="Nein" required> Nein</label></fieldset><label>Welche Verpflegung?<input name="foodDescription" maxlength="500"></label><label>Beschreibung (optional)<textarea name="description" maxlength="1000" rows="3"></textarea></label><button class="primary-button" type="submit">Änderungen zur Freigabe einreichen</button><button class="secondary-button" id="cancelStandEdit" type="button">Bearbeitung beenden</button></form>`;
$('#page-anmeldung .form-shell').append(standEditPanel);
const standEditForm=$('#standEditForm'),standEditAccess=$('#standEditAccess'),standEditStatus=$('#standEditStatus');
const standEditExit=$('#cancelStandEdit');standEditPanel.append(standEditExit);standEditExit.hidden=true;
// Kopiere die vorhandene Kategorienstruktur. Kommas bleiben Teil des Kategorienamens.
for(const group of $$('#registrationForm .category-group')){
 const copy=group.cloneNode(true);copy.open=false;copy.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
 copy.querySelectorAll('input').forEach(input=>input.checked=false);$('#standEditCategories').append(copy);
}
let standEditCredentials=null,standEditBase=null,standEditSequence=0;
function getStandEditCredentials(){return standEditCredentials?{...standEditCredentials}:null}
function notifyStandEditor(){window.dispatchEvent(new CustomEvent('stand-editor-change'))}
function clearStandEditor(){
 standEditSequence++;standEditCredentials=null;standEditBase=null;
 standEditAccess.reset();standEditForm.reset();standEditForm.hidden=true;standEditAccess.hidden=false;
 standEditAccess.querySelector('button').disabled=false;standEditForm.querySelector('button[type="submit"]').disabled=false;
 $('#standEditCategories').querySelectorAll('[data-extra-category]').forEach(node=>node.remove());
 standEditExit.hidden=true;notifyStandEditor();
}
function standEditError(error){
 const message=error?.message||'';
 if(message.includes('app_inactive'))return 'Die App ist derzeit pausiert. Kontakt: flohmarkt@dudenhofen.org.';
 if(message.includes('edit_already_pending'))return 'Es liegt bereits ein Änderungsantrag vor. Bitte warte auf die Entscheidung des Organisationsteams.';
 if(message.includes('stand_changed_reload'))return 'Der Stand wurde inzwischen verändert. Bitte lade ihn erneut und prüfe deine Änderungen.';
 if(message.includes('edit_unchanged'))return 'Du hast noch keine Angaben geändert.';
 if(message.includes('invalid_edit'))return 'Bitte prüfe Adresse, Angebote und Verpflegungsangaben.';
 if(['PGRST202','42883'].includes(error?.code))return 'Die Bearbeitungsfunktion ist noch nicht eingerichtet. Bitte kontaktiere flohmarkt@dudenhofen.org.';
 return 'Die Anfrage konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten. Bitte später erneut versuchen.';
}
function standEditAuthFailure(){return 'Anmeldenummer und Phrase passen nicht zusammen, der Stand ist noch nicht veröffentlicht oder die Prüfung ist vorübergehend gesperrt. Nach mehreren Fehlversuchen bitte 15 Minuten warten. Ohne Phrase: flohmarkt@dudenhofen.org.'}
function renderStandEditor(stand){
 standEditForm.elements.address.value=streetAddress(stand.address);
 const normalized=normalizeCategories(stand.categories||[]),known=new Set();
 standEditForm.querySelectorAll('[name="category"]').forEach(input=>{input.checked=normalized.includes(input.value);known.add(input.value)});
 const extras=normalized.filter(value=>!known.has(value));
 // Historische oder freie Kategorien unverändert als ganze Werte erhalten.
 for(const value of extras){const label=document.createElement('label');label.dataset.extraCategory='true';const input=document.createElement('input');input.type='checkbox';input.name='category';input.value=value;input.checked=true;label.append(input,document.createTextNode(value));$('#standEditCategories').append(label)}
 standEditForm.querySelectorAll('[name="foodAvailable"]').forEach(input=>input.checked=input.value===stand.food_available);
 standEditForm.elements.foodDescription.value=stand.food_description||'';standEditForm.elements.description.value=stand.description||'';
 syncStandEditFood();standEditAccess.hidden=true;standEditForm.hidden=false;standEditForm.elements.address.focus();
}
function syncStandEditFood(){const yes=standEditForm.querySelector('[name="foodAvailable"]:checked')?.value==='Ja';standEditForm.elements.foodDescription.disabled=!yes;standEditForm.elements.foodDescription.required=yes;standEditForm.elements.foodDescription.closest('label').hidden=!yes}
standEditForm.querySelectorAll('[name="foodAvailable"]').forEach(input=>input.addEventListener('change',syncStandEditFood));
standEditAccess.addEventListener('submit',async event=>{
 event.preventDefault();if(!standEditAccess.reportValidity())return;
 if(!supabaseClient){standEditStatus.textContent='Die Bearbeitung ist gerade nicht erreichbar.';return}
 const data=new FormData(standEditAccess),id=String(data.get('registrationId')||'').trim(),phrase=String(data.get('phrase')||'').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){standEditStatus.textContent='Bitte die vollständige Anmeldenummer aus deiner Bestätigung eingeben.';return}
 const sequence=++standEditSequence,button=standEditAccess.querySelector('button');button.disabled=true;standEditStatus.textContent='Anmeldedaten werden geprüft …';
 try{
  const {data:result,error}=await supabaseClient.rpc('load_stand_for_edit',{p_id:id,p_phrase:phrase});
  if(sequence!==standEditSequence)return;
  if(error){standEditStatus.textContent=standEditError(error);return}
  if(!result?.stand){standEditStatus.textContent=standEditAuthFailure();return}
  standEditCredentials={id,phrase};standEditBase=result.stand;standEditAccess.elements.phrase.value='';standEditAccess.hidden=true;standEditExit.hidden=false;notifyStandEditor();
  if(result.pending){standEditBase=null;standEditForm.hidden=true;standEditStatus.textContent='Es liegt bereits ein Änderungsantrag vor. Dein bisheriger Stand bleibt bis zur Freigabe unverändert. Ein Standfoto kannst du am Flohmarkttag trotzdem separat einreichen.';return}
  renderStandEditor(result.stand);standEditStatus.textContent='Ändere deine Standangaben oder reiche am Flohmarkttag ein Foto ein. Beides benötigt eine eigene Freigabe.';
 }catch{if(sequence===standEditSequence)standEditStatus.textContent='Verbindung fehlgeschlagen. Bitte später erneut versuchen.'}
 finally{if(sequence===standEditSequence)button.disabled=false}
});
standEditForm.addEventListener('submit',async event=>{
 event.preventDefault();if(!standEditForm.reportValidity()||!standEditCredentials||!standEditBase)return;
 const data=new FormData(standEditForm),categories=data.getAll('category'),other=String(data.get('otherOffer')||'').trim();if(other)categories.push('Sonstiges: '+other);
 if(!categories.length){standEditStatus.textContent='Bitte wähle mindestens ein Verkaufsangebot.';return}
 const proposed={address:localStandAddress(data.get('address')),categories,food_available:data.get('foodAvailable'),food_description:data.get('foodAvailable')==='Ja'?String(data.get('foodDescription')||'').trim():'',description:String(data.get('description')||'').trim()};
 const sequence=standEditSequence,credentials=standEditCredentials,button=standEditForm.querySelector('button[type="submit"]');button.disabled=true;standEditStatus.textContent='Änderungen werden eingereicht …';
 try{
  const {data:accepted,error}=await supabaseClient.rpc('request_stand_edit',{p_id:credentials.id,p_phrase:credentials.phrase,p_data:proposed,p_base:standEditBase});
  if(sequence!==standEditSequence)return;
  if(error){standEditStatus.textContent=standEditError(error);return}
  if(accepted!==true){clearStandEditor();standEditStatus.textContent=standEditAuthFailure();return}
  standEditForm.reset();standEditForm.hidden=true;standEditBase=null;standEditStatus.textContent='Dein Änderungsantrag wurde gespeichert. Erst nach Adminfreigabe werden die neuen Angaben veröffentlicht. Ein Foto kannst du am Flohmarkttag weiterhin separat einreichen.';
 }catch{if(sequence===standEditSequence)standEditStatus.textContent='Verbindung fehlgeschlagen. Deine Eingaben bleiben erhalten.'}
 finally{if(sequence===standEditSequence)button.disabled=false}
});
$('#cancelStandEdit').addEventListener('click',()=>{clearStandEditor();standEditStatus.textContent='Bearbeitung beendet.'});
standEditPanel.addEventListener('toggle',()=>{if(!standEditPanel.open){clearStandEditor();standEditStatus.textContent=''}});
window.addEventListener('hashchange',()=>{if(location.hash!=='#anmeldung'){clearStandEditor();standEditStatus.textContent=''}});
window.addEventListener('pagehide',clearStandEditor);

let standEditRequestSequence=0;
function standEditSummary(data){return `<dl><dt>Adresse</dt><dd>${escapeHtml(data.address||'')}</dd><dt>Angebote</dt><dd><ul>${(data.categories||[]).map(value=>`<li>${escapeHtml(value)}</li>`).join('')}</ul></dd><dt>Verpflegung</dt><dd>${escapeHtml(data.food_available==='Ja'?(data.food_description||'Ja'):'Nein')}</dd><dt>Beschreibung</dt><dd>${escapeHtml(data.description||'–')}</dd></dl>`}
async function loadStandEdits(){
 if(!supabaseClient||adminDashboard.hidden)return;
 const version=adminSessionVersion,sequence=++standEditRequestSequence,host=$('#standEditRequests');
 try{
  const {data,error}=await supabaseClient.rpc('admin_stand_edits');
  if(version!==adminSessionVersion||sequence!==standEditRequestSequence||adminDashboard.hidden)return;
  if(error)throw error;
  $('#standEditCount').textContent=String((data||[]).length);updateAdminTodoCount();
  host.innerHTML=(data||[]).map(request=>`<article class="admin-application"><h3>${escapeHtml(request.before.address)}</h3><div class="stand-edit-comparison"><section><h4>Bisher veröffentlicht</h4>${standEditSummary(request.before)}</section><section><h4>Beantragte Änderungen</h4>${standEditSummary(request.proposed)}</section></div><div class="admin-actions"><button class="primary-button" type="button" data-edit-approve="${escapeHtml(request.id)}">Änderungen freigeben</button><button class="secondary-button" type="button" data-edit-reject="${escapeHtml(request.id)}">Ablehnen</button></div><p role="status"></p></article>`).join('')||'Keine offenen Änderungsanträge.';
  host.querySelectorAll('button').forEach(button=>button.addEventListener('click',async()=>{
   if(version!==adminSessionVersion||adminDashboard.hidden)return;
   const approve=Boolean(button.dataset.editApprove),article=button.closest('article'),status=article.querySelector('[role="status"]');
   if(!confirm(approve?'Diese Änderungen prüfen und veröffentlichen?':'Diesen Änderungsantrag ablehnen?'))return;
   article.querySelectorAll('button').forEach(node=>node.disabled=true);
   try{
    const {data:done,error}=await supabaseClient.rpc('moderate_stand_edit',{p_id:button.dataset.editApprove||button.dataset.editReject,p_approve:approve});
    if(version!==adminSessionVersion||adminDashboard.hidden)return;
    if(error){status.textContent=(error.message?.includes('stand_changed_reload')||error.message?.includes('stand_not_published'))?'Der Stand wurde inzwischen verändert oder entfernt. Bitte diesen veralteten Antrag ablehnen und einen neuen Antrag anfordern.':'Entscheidung konnte nicht gespeichert werden. Bitte erneut versuchen.';return}
    if(!done){status.textContent='Der Antrag wurde bereits bearbeitet. Bitte die Liste neu laden.';return}
    await Promise.allSettled([loadStandEdits(),loadAdminPublishedStands(),loadPublishedStands(),loadAuditLog()]);
   }catch{if(version===adminSessionVersion&&!adminDashboard.hidden)status.textContent='Verbindung fehlgeschlagen. Bitte erneut versuchen.'}
   finally{if(version===adminSessionVersion&&!adminDashboard.hidden)article.querySelectorAll('button').forEach(node=>node.disabled=false)}
  }));
 }catch{if(version===adminSessionVersion&&sequence===standEditRequestSequence&&!adminDashboard.hidden){$('#standEditCount').textContent='–';host.textContent='Änderungsanträge konnten nicht geladen werden. Bitte Supabase-Erweiterung v110 und Verbindung prüfen.';updateAdminTodoCount()}}
}
