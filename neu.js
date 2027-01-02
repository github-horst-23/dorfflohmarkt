// New surface for the Dorfflohmarkt app. All data access stays in app.js, stand-edit.js and
// stand-photos.js, which are copied unchanged. This file only replaces how things are shown.
(()=>{
'use strict';
const esc=escapeHtml,icon=name=>`<svg class="n-i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const smiley='<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#gesicht"/></svg>';
const PAGES=['start','karte','favoriten','anmeldung','nachbefragung','hinweise','admin'];
const wide=matchMedia('(min-width:900px)'),calm=matchMedia('(prefers-reduced-motion:reduce)');
const count=(n,one='Stand',many='Stände')=>`${n} ${n===1?one:many}`;
const layer=()=>history.state?.neu||{};
const pushLayer=state=>history.pushState({neu:state},'');
const currentPage=()=>{const name=location.hash.slice(1);return PAGES.includes(name)?name:'start'};
const phase=()=>{if(countdownVisible!==true)return 'offen';const now=new Date();return now<marketDay?'vor':now<marketDayEnd?'tag':'nach'};
let known=appActive!==null,navigated=false,here=null,hereMarker=null,tourPlan=null,tourOn=false,tourLine=null,openId=null,fitted=false,opened=false;

if(window.NEU_INSTALL_MARK)try{sessionStorage.removeItem('dorf-install-offer')}catch{}

/* ---------- names and distances ---------- */
function shortCategory(value,context=true){
  const text=String(value).replace(/^Sonstiges:\s*/i,''),group=/\((.+?)(?: Jahre)?\)$/.exec(text)?.[1];
  if(/^Kleidung \(/.test(text))return (context?'Kleidung ':'')+group;
  if(/^Spielsachen/.test(text))return 'Spielzeug & Bücher '+group.replace(/^\D+/,'');
  if(/^Spiele \/ Bücher/.test(text))return 'Spiele & Bücher'+(context?'':' für Erwachsene');
  if(/^Musik \/ Filme/.test(text))return 'Musik, Filme, Medien';
  if(text==='Elektronik Kleingeräte')return 'Kleine Elektrogeräte';
  if(text==='Elektronik Großgeräte')return 'Große Elektrogeräte';
  if(/^Fahrräder, Roller/.test(text))return (context?'Räder ':'')+group;
  if(text==='Antiquitäten / Sammlerobjekte')return 'Antiquitäten, Sammlerstücke';
  return text;
}
const offers=stand=>(stand.categories||[]).map(value=>shortCategory(value)).join(', ').replace(/(\d)–(\d)/g,'$1\u2060–\u2060$2')||'Noch keine Angaben zum Angebot';
const food=stand=>stand.food_available==='Ja'?(stand.food_description||'Mit Verpflegung'):'';
const metres=(a,b)=>{const rad=Math.PI/180,x=(b.lng-a.lng)*rad*Math.cos((a.lat+b.lat)/2*rad),y=(b.lat-a.lat)*rad;return Math.hypot(x,y)*6371000};
const away=stand=>here&&hasStandPosition(stand)?`${walkingDistance(metres(here,stand))} Luftlinie`:'';
const walkURL=stand=>hasStandPosition(stand)?mapsWalkingURL(null,[stand]):`https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${encodeURIComponent(stand.address)}`;
const hasPhoto=id=>Boolean(globalThis.DorfStandPhotos?.button(id));

const baseCounts=renderCounts;
window.renderCounts=function(){baseCounts();$('#drawerFavCount').toggleAttribute('data-leer',!favorites.length)};

/* ---------- toast with an optional action ---------- */
window.toast=function(text,action='',run=null){
  text=text.replace('Einmaligen Token','Anmeldecode').replace('Tokens sind','Anmeldecodes sind').replace('Token','Anmeldecode');
  const box=$('#toast'),label=document.createElement('span'),button=document.createElement('button');
  label.textContent=text;button.type='button';button.textContent=action;button.hidden=!action;
  button.addEventListener('click',()=>{box.classList.remove('show');run?.()});
  box.replaceChildren(label,button);box.classList.add('show');
  clearTimeout(window.toast.timer);window.toast.timer=setTimeout(()=>box.classList.remove('show'),action?8000:Math.max(2800,text.length*55));
};

/* ---------- search and filters ---------- */
featureFilters.kids=false;
window.matches=function(stand){
  const categories=stand.categories||[],mains=categories.map(mainCategory);
  const text=[stand.address,...categories,...mains,stand.food_available==='Ja'?`Verpflegung Essen Trinken ${stand.food_description||''}`:''].join(' ').toLowerCase();
  return (!search||search.split(/\s+/).every(word=>text.includes(word)))&&(activeFilter==='Alle'||mains.includes(activeFilter))&&
    (!featureFilters.kids||categories.some(value=>/Kinder/.test(value)))&&
    (!featureFilters.favorites||favorites.includes(stand.id))&&(!featureFilters.food||stand.food_available==='Ja');
};
const baseFilterSelection=renderFilterSelection;
window.renderFilterSelection=function(){
  baseFilterSelection();
  const all=$('#filters [data-filter="Alle"]'),on=activeFilter==='Alle'&&!Object.values(featureFilters).some(Boolean);
  all.classList.toggle('selected',on);all.setAttribute('aria-pressed',String(on));
};
function resetFilters(){
  activeFilter='Alle';for(const key of Object.keys(featureFilters))featureFilters[key]=false;
  search='';$('#searchInput').value='';$('#clearSearch').classList.remove('visible');renderFilterSelection();
}
$('#filters').addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  closeStand();endTour();
  if(button.dataset.filter==='Alle')featureFilters.kids=false;
  else if(button.dataset.filter===activeFilter){ // A second tap removes the category again.
    event.stopPropagation();activeFilter='Alle';renderFilterSelection();applyMapFilter();
  }
},true);
const chips=$$('#filters button').map(button=>{const number=document.createElement('span');button.append(' ',number);return [button,number]});
function renderChipCounts(){
  for(const [button,number] of chips){
    const {filter,feature}=button.dataset;
    number.textContent=String(stands.filter(stand=>filter?filter==='Alle'||(stand.categories||[]).some(value=>mainCategory(value)===filter)
      :feature==='food'?stand.food_available==='Ja':feature==='favorites'?favorites.includes(stand.id):(stand.categories||[]).some(value=>/Kinder/.test(value))).length);
  }
}
$('#searchInput').addEventListener('input',()=>{closeStand();endTour();if(sheet==='peek')setSheet('half')});
$('#searchInput').addEventListener('keydown',event=>{if(event.key==='Enter')event.currentTarget.blur()});
$('#clearSearch').addEventListener('click',()=>$('#searchInput').focus());

/* ---------- list ---------- */
function starButton(stand){
  const saved=favorites.includes(stand.id);
  return `<button type="button" class="n-stern" data-merk="${esc(stand.id)}" aria-pressed="${saved}" aria-label="${esc(streetAddress(stand.address))} merken">${icon('stern')}</button>`;
}
function standRow(stand){
  const meta=[away(stand)&&`<span>${away(stand)}</span>`,food(stand)&&`<span class="n-essen">${esc(food(stand))}</span>`,hasPhoto(stand.id)&&'<span>Mit Foto</span>',visited().includes(stand.id)&&'<span>Besucht</span>'].filter(Boolean).join('');
  return `<article class="n-stand"><button type="button" class="n-oeffnen" data-stand="${esc(stand.id)}"><b>${esc(streetAddress(stand.address))}</b><span class="n-waren">${esc(offers(stand))}</span>${meta?`<span class="n-meta">${meta}</span>`:''}</button>${starButton(stand)}</article>`;
}
function keepFocus(render){
  const active=document.activeElement,key=['merk','besucht','stand'].find(name=>active?.dataset?.[name]);
  const host=key&&active.closest('[id]')?.id,id=key&&active.dataset[key];render();
  if(key&&!active.isConnected)$$(`#${host} [data-${key}]`).find(node=>node.dataset[key]===id)?.focus({preventScroll:true});
}
window.renderStands=function(){keepFocus(()=>{
  const found=stands.filter(matches).sort(compareStandAddresses);
  if(tourOn)$('#standGrid').innerHTML=tourOrder().map(standRow).join('');
  else if(here){
    const near=stand=>hasStandPosition(stand)?metres(here,stand):Infinity;
    $('#standGrid').innerHTML=[...found].sort((a,b)=>near(a)-near(b)||compareStandAddresses(a,b)).map(standRow).join('');
  }else $('#standGrid').innerHTML=[['north','Dudenhofen Nord'],['south','Dudenhofen Süd']].map(([area,label])=>{
    const list=found.filter(stand=>standArea(stand)===area);
    return list.length?`<h2 class="n-gebiet">${label} <span>${list.length}</span></h2>${list.map(standRow).join('')}`:'';
  }).join('');
  $('#neuAnzahl').textContent=count(found.length);
  $('#neuSortierung').textContent=here?'die nächsten zuerst':'';
  if(tourOn){const open=tourOrder().filter(stand=>!visited().includes(stand.id)).length;$('#neuAnzahl').textContent='Dein Rundweg';$('#neuSortierung').textContent=open?`noch ${count(open)}`:'alle Stände besucht'}
  $('#neuTipp').hidden=opened||tourOn||favorites.length>0||!found.length;
  const empty=$('#noStands');empty.hidden=found.length>0;
  empty.innerHTML=stands.length?`Dazu haben wir nichts gefunden.<button type="button" class="n-knopf n-hell" data-alles>Alle Stände zeigen</button>`:'Noch keine Stände veröffentlicht. Sobald der Ortsverein Anmeldungen freigibt, erscheinen sie hier.';
  $('#standGrid').closest('.n-liste').classList.toggle('n-ohne',!found.length);
  $('#resultCount').textContent=count(found.length);
  renderFavoriteRoute(currentRouteFavorites());renderChipCounts();renderCounts();renderTour();refreshStandPins();renderStart();
  if(openId)stands.some(stand=>stand.id===openId)?renderDetail():closeStand();
  if($('#qualityReport'))renderQualityReport();
})};
function toggleFavorite(id){
  const saved=favorites.includes(id);
  favorites=saved?favorites.filter(value=>value!==id):[...favorites,id];
  if(tourOn)endTour(false);
  saveFavs();
  let hinted=true;try{hinted=Boolean(localStorage.getItem('flohmarkt-neu-hinweis'))}catch{}
  if(!saved&&!hinted&&!appInstalled){
    try{localStorage.setItem('flohmarkt-neu-hinweis','1')}catch{}
    toast('Gemerkt! App auf den Startbildschirm legen?','Installieren',()=>showInstallOffer(true));
  }else toast(saved?'Von der Merkliste genommen.':'Auf deiner Merkliste.');
}

/* ---------- sheet ---------- */
const sheetBox=$('#neuBlatt'),grip=$('#neuGriff');let sheet='peek';
const sheetOffset=position=>{const height=sheetBox.offsetHeight;return position==='full'?0:position==='half'?height*.42:Math.max(0,height-64)};
function setSheet(position){
  sheet=position;const flat=wide.matches;$('#page-karte').dataset.blatt=position;
  sheetBox.style.transform=flat?'':`translateY(${sheetOffset(position)}px)`;
  grip.setAttribute('aria-expanded',String(flat||position!=='peek'));
  $('#neuListe').inert=!flat&&position==='peek';
  $('#neuListe').style.paddingBottom=flat?'':`${sheetOffset(position)+20}px`;
}
{
  let startY=null,from=0,moved=0;
  grip.addEventListener('pointerdown',event=>{if(wide.matches)return;startY=event.clientY;from=sheetOffset(sheet);moved=0;grip.setPointerCapture(event.pointerId);sheetBox.classList.add('n-zieht')});
  grip.addEventListener('pointermove',event=>{if(startY===null)return;moved=event.clientY-startY;sheetBox.style.transform=`translateY(${Math.max(0,Math.min(sheetOffset('peek'),from+moved))}px)`});
  const end=()=>{
    if(startY===null)return;startY=null;sheetBox.classList.remove('n-zieht');
    if(Math.abs(moved)<6)return setSheet(sheet);
    const at=from+moved+Math.sign(moved)*60;
    setSheet(['full','half','peek'].reduce((a,b)=>Math.abs(sheetOffset(a)-at)<Math.abs(sheetOffset(b)-at)?a:b));
  };
  grip.addEventListener('pointerup',end);grip.addEventListener('pointercancel',end);
  grip.addEventListener('click',()=>{if(!wide.matches&&Math.abs(moved)<6)setSheet(sheet==='peek'?'half':'peek');moved=0});
}
new ResizeObserver(()=>{if(sheetBox.offsetHeight)setSheet(sheet)}).observe($('#page-karte'));

/* ---------- map ---------- */
const padding=()=>{const low=$('#mapCanvas').clientHeight<420;return wide.matches?{paddingTopLeft:[60,60],paddingBottomRight:[60,60]}:{paddingTopLeft:[36,low?90:tourOn?210:150],paddingBottomRight:[tourOn?70:36,low?84:110]}};
const fit=(points,maxZoom)=>{townMap.fitBounds(points,{...padding(),maxZoom,animate:false});if(townMap.getZoom()<14)townMap.setZoom(14,{animate:false})};
const mapVisible=()=>townMap&&$('#mapCanvas').clientWidth&&$('#mapCanvas').clientHeight;
const baseStartupView=applyStartupMapView;
window.applyStartupMapView=function(){
  if(!mapVisible())return;
  const placed=stands.filter(hasStandPosition);
  if(fitted||!placed.length){baseStartupView();return}
  mapStartupViewPending=false;fitted=true;townMap.invalidateSize({pan:false});
  fit(placed.map(stand=>[stand.lat,stand.lng]),16);
};
function pinIcon(stand,number=0){
  const saved=favorites.includes(stand.id),seen=visited().includes(stand.id),front=saved?'#ffe100':'#13284f',back=saved?'#1047ae':'#ffe100';
  const face=number?`<text x="22" y="28" text-anchor="middle" font-size="19" font-weight="800" fill="${front}">${number}</text>`
    :`<path d="M12 18q3-4 7 0M13 26q9 9 18-1" fill="none" stroke="${front}" stroke-width="2.600" stroke-linecap="round"/><circle cx="29" cy="17" r="2.800" fill="${front}"/>`;
  return L.divIcon({className:`n-pin${openId===stand.id?' n-an':''}${seen?' n-besucht':''}`,iconSize:[44,52],iconAnchor:[22,51],
    html:`<svg viewBox="0 0 44 52" aria-hidden="true"><path d="M22 51 12 38h20z" fill="#1047ae"/><circle cx="22" cy="21" r="19" fill="${back}" stroke="#fff" stroke-width="3"/>${face}${stand.food_available==='Ja'?'<circle cx="37" cy="7" r="6.500" fill="#0d7a5f" stroke="#fff" stroke-width="2"/><path d="M34.500 7h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M37 4.500v5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>':''}</svg>`});
}
window.refreshStandPins=function(){
  updateMapStandCount();if(!townMap)return;
  standPinMarkers.forEach(marker=>townMap.removeLayer(marker));standPinMarkers.length=0;
  const order=tourOn?tourOrder():[],visible=stands.filter(stand=>hasStandPosition(stand)&&(tourOn?order.includes(stand):matches(stand)));
  const credit='Positionsdaten &copy; <a href="https://www.here.com/">HERE</a>',needed=visible.some(stand=>stand.geocodingSource===GEOCODING_PROVIDER);
  if(needed!==geocodingPositionAttribution){townMap.attributionControl[needed?'addAttribution':'removeAttribution'](credit);geocodingPositionAttribution=needed}
  for(const stand of visible){
    const number=order.indexOf(stand)+1;
    const label=[number?`${number}. Stopp`:'',stand.address,favorites.includes(stand.id)?'Gemerkt':'',food(stand)].filter(Boolean).join(' · ');
    const marker=L.marker([stand.lat,stand.lng],{icon:pinIcon(stand,number),title:label,alt:label,standId:stand.id,riseOnHover:true,zIndexOffset:openId===stand.id?1000:0}).addTo(townMap);
    marker.getElement()?.setAttribute('aria-label',label);
    marker.on('click',()=>openStand(stand.id));marker.on('keypress',event=>{if(/^(Enter| )$/.test(event.originalEvent.key)){event.originalEvent.preventDefault();openStand(stand.id)}});standPinMarkers.push(marker);
  }
  if(!fitted)applyStartupMapView();
};
if(townMap){
  townMap.zoomControl.setPosition('bottomright');
  townMap.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  const small=()=>$('#mapCanvas').classList.toggle('n-klein',townMap.getZoom()<16);
  townMap.on('zoomend',small);small();
  townMap.on('click',()=>{closeLayers();if(openId)leaveStand();else if(sheet!=='peek')setSheet('peek')});
  townMap.on('dragstart',()=>{fitted=true});
}else $('.n-knoepfe').hidden=true;
function closeLayers(){$('#neuEbenen').hidden=true;$('#neuEbenenKnopf').setAttribute('aria-expanded','false')}
$('#neuEbenenKnopf').addEventListener('click',()=>{const box=$('#neuEbenen');box.hidden=!box.hidden;$('#neuEbenenKnopf').setAttribute('aria-expanded',String(!box.hidden))});
$('#neuEbenen').addEventListener('click',()=>setTimeout(closeLayers,0));
$('#neuStandort').addEventListener('click',async event=>{
  const button=event.currentTarget;if(button.disabled)return;
  button.disabled=true;button.classList.add('n-sucht');
  try{
    here=await favoriteRouter.getLocation();
    hereMarker?.remove();
    hereMarker=L.marker([here.lat,here.lng],{icon:L.divIcon({className:'n-ich',iconSize:[22,22]}),interactive:false,keyboard:false,zIndexOffset:-500}).addTo(townMap);
    const nearest=Math.min(...stands.filter(hasStandPosition).map(stand=>metres(here,stand)));
    renderStands();
    if(nearest>3000)toast('Du bist gerade weiter weg. Die Karte bleibt in Dudenhofen.');
    else{fitted=true;townMap.setView([here.lat,here.lng],Math.max(16,townMap.getZoom()),{animate:!calm.matches});toast('Die nächsten Stände stehen jetzt zuerst.')}
  }catch(error){toast(String(error.message||'Dein Standort ist gerade nicht verfügbar.').replace(' und plane erneut',''))}
  finally{button.disabled=false;button.classList.remove('n-sucht')}
});

/* ---------- one stand ---------- */
const detail=$('#neuDetail');
function renderDetail(){
  const stand=stands.find(value=>value.id===openId);if(!stand)return;
  const saved=favorites.includes(openId),meta=[away(stand)].filter(Boolean);
  detail.innerHTML=`<button type="button" class="n-zu" data-zu-detail aria-label="Schließen">${icon('x')}</button><h2>${esc(streetAddress(stand.address))}</h2>${meta.length?`<p class="n-meta">${esc(meta[0])}</p>`:''}<ul class="n-tags">${food(stand)?`<li class="n-essen">${esc(food(stand))}</li>`:''}${(stand.categories||[]).map(value=>`<li>${esc(String(value).replace(/^Sonstiges:\s*/i,''))}</li>`).join('')||'<li>Noch keine Angaben zum Angebot</li>'}</ul>${globalThis.DorfStandPhotos?.button(stand.id)||''}${hasStandPosition(stand)?'':'<p class="n-hinweis">Die genaue Position auf der Karte fehlt noch.</p>'}<div class="n-zwei"><button type="button" class="n-knopf n-hell" data-merk="${esc(stand.id)}" aria-pressed="${saved}">${icon('stern')}${saved?'Gemerkt':'Merken'}</button><a class="n-knopf" href="${esc(walkURL(stand))}" target="_blank" rel="noopener noreferrer">${icon('geh')}Hinlaufen</a></div>`;
}
let returnFocus=null;
function showStand(id){
  const stand=stands.find(value=>value.id===id);if(!stand)return;
  if(openId===null)returnFocus=document.activeElement?.dataset?.stand||null;
  openId=id;opened=true;$('#neuTipp').hidden=true;renderDetail();detail.hidden=false;$('#page-karte').classList.add('n-mit-detail');
  if(!wide.matches)setSheet('peek');
  refreshStandPins();closeLayers();
  if(townMap&&hasStandPosition(stand)&&mapVisible()){
    const zoom=townMap.getZoom(),shift=wide.matches?0:(detail.offsetHeight-110)/2;fitted=true;
    townMap.panTo(townMap.unproject(townMap.project([stand.lat,stand.lng],zoom).add([0,shift]),zoom),{animate:!calm.matches});
  }
  detail.focus({preventScroll:true});
}
function closeStand(){
  if(openId===null)return;openId=null;
  detail.hidden=true;$('#page-karte').classList.remove('n-mit-detail');refreshStandPins();
  if(returnFocus)$$('#standGrid [data-stand]').find(node=>node.dataset.stand===returnFocus)?.focus({preventScroll:true});
}
function leaveStand(){if(layer().stand)history.back();else closeStand()}
function openStand(id){
  if(currentPage()!=='karte')showPage('karte');
  if(layer().stand)history.replaceState({neu:{stand:id}},'');else pushLayer({stand:id});
  showStand(id);
}

/* ---------- list of remembered stands as a walk ---------- */
const SEEN_KEY='flohmarkt-neu-besucht',dayKey=()=>`${marketDay.getFullYear()}-${marketDay.getMonth()+1}-${marketDay.getDate()}`;
let seenMemory=null;
function visited(){
  try{seenMemory=JSON.parse(localStorage.getItem(SEEN_KEY))||seenMemory}catch{}
  return seenMemory?.day===dayKey()&&Array.isArray(seenMemory.ids)?seenMemory.ids:[];
}
function toggleVisited(id){
  const ids=visited();seenMemory={day:dayKey(),ids:ids.includes(id)?ids.filter(value=>value!==id):[...ids,id]};
  try{localStorage.setItem(SEEN_KEY,JSON.stringify(seenMemory))}catch{}
  renderStands();
}
const planned=()=>tourPlan&&tourPlan.signature===routeSignature(currentRouteFavorites())?tourPlan:null;
function tourOrder(){
  const favs=currentRouteFavorites(),plan=planned();
  if(plan)return plan.legs.map(leg=>favs.find(stand=>stand.id===leg.stop.id)).filter(Boolean);
  const left=favs.filter(hasStandPosition),order=[];let at=here||left[0];
  while(left.length){left.sort((a,b)=>metres(at,a)-metres(at,b));at=left.shift();order.push(at)}
  return [...order,...favs.filter(stand=>!hasStandPosition(stand))];
}
function renderTour(){
  const order=tourOrder(),plan=planned(),seen=visited(),open=order.filter(stand=>!seen.includes(stand.id));
  $('#neuMerkVoll').hidden=!order.length;$('#neuMerkLeer').hidden=order.length>0;
  $('#favoritesSummary').textContent=!order.length?'':open.length<order.length?`${count(order.length)}, ${open.length?`noch ${open.length} offen`:'alle besucht'}`:count(order.length);
  $('#neuTourKarte').disabled=!townMap||!order.some(hasStandPosition);
  if(!plan&&order.length&&!favoriteRouteState.busy&&/^Die Reihenfolge wird ab deinem/.test($('#routePlannerMessage').textContent))
    $('#routePlannerMessage').textContent='';
  $('#neuTour').innerHTML=order.map((stand,index)=>{
    const done=seen.includes(stand.id),leg=plan?.legs[index],name=esc(streetAddress(stand.address));
    const meta=[leg?`${walkingDistance(leg.distance)}, etwa ${walkingTime(leg.duration)}${index?' weiter':' ab deinem Standort'}`:away(stand),food(stand)].filter(Boolean).map(esc).join(' · ');
    return `<li class="${done?'n-fertig':''}"><span class="n-nr" aria-hidden="true">${done?'✓':index+1}</span><div><button type="button" class="n-oeffnen" data-stand="${esc(stand.id)}"><b>${name}</b><span class="n-waren">${esc(offers(stand))}</span>${meta?`<span class="n-meta">${meta}</span>`:''}</button><div class="n-taten"><button type="button" data-besucht="${esc(stand.id)}" aria-pressed="${done}" aria-label="${done?'Besucht':'Abhaken'}: ${name}">${done?'Besucht':'Abhaken'}</button><a href="${esc(walkURL(stand))}" target="_blank" rel="noopener noreferrer" aria-label="Hinlaufen: ${name}, öffnet Google Maps">Hinlaufen</a><button type="button" data-merk="${esc(stand.id)}" aria-label="Entfernen: ${name}">Entfernen</button></div></div></li>`;
  }).join('');
}
window.showFavoriteRoute=function(result){
  const {origin,legs,exact}=result,host=$('#favoriteRouteResult');
  tourPlan={...result,signature:routeSignature(currentRouteFavorites())};
  const time=new Date(origin.timestamp).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  const precision=Number.isFinite(origin.accuracy)&&origin.accuracy>100?` Dein Standort ist nur auf etwa ${Math.round(origin.accuracy)} m genau.`:'';
  const segments=[];
  for(let start=0;start<legs.length;start+=4){ // Google Maps accepts three stops in between on phones.
    const portion=legs.slice(start,start+4),from=start?legs[start-1].stop:origin;
    segments.push(`<a class="n-knopf n-hell" href="${esc(mapsWalkingURL(from,portion.map(leg=>leg.stop)))}" target="_blank" rel="noopener noreferrer">${legs.length<=4?'In Google Maps öffnen':`Etappe ${segments.length+1}: ${portion.length>1?`Stopps ${start+1}–${start+portion.length}`:`Stopp ${start+1}`}`}</a>`);
  }
  host.innerHTML=`<h2>${walkingDistance(result.distance)}, etwa ${walkingTime(result.duration)}</h2><p>Ab deinem Standort um ${time} Uhr, ohne Rückweg.${precision}${exact?'':' Bei mehr als 16 Stopps ist die Reihenfolge eine Näherung.'}</p><div class="n-etappen">${segments.join('')}</div><details><summary>Hinweise zur Route</summary><p>Folge der Reihenfolge in der Liste. Google Maps kann Wege anders berechnen. Falls dort Zwischenstopps fehlen, nutze „Hinlaufen“ am jeweiligen Stand. „Neu planen“ startet an deinem dann aktuellen Standort.</p></details><p class="route-credit">Fußwege: <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener noreferrer">FOSSGIS / OSRM</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap-Mitwirkende</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Karte verbessern</a></p>`;
  host.hidden=false;renderTour();
};
function startTour(){
  resetFilters();tourOn=true;showPage('karte');setSheet('peek');renderStands();
  $('#neuTourEnde').hidden=false;
  const open=tourOrder().filter(stand=>hasStandPosition(stand)&&!visited().includes(stand.id)),from=planned()?.origin||here;
  const points=[...(from&&open.length&&metres(from,open[0])<3000?[from]:[]),...open].map(point=>[point.lat,point.lng]);
  tourLine?.remove();fitted=true;
  if(!open.length){toast('Alle gemerkten Stände sind besucht.');return}
  tourLine=L.polyline(points,{color:'#1047ae',weight:5,dashArray:'2 11',lineCap:'round',interactive:false}).addTo(townMap);
  requestAnimationFrame(()=>{townMap.invalidateSize({pan:false});fit(points,17)});
  toast('Die Linie zeigt die Reihenfolge, nicht den genauen Weg.');
}
function endTour(render=true){
  if(!tourOn)return;tourOn=false;tourLine?.remove();tourLine=null;$('#neuTourEnde').hidden=true;if(render)renderStands();
}
$('#neuTourKarte').addEventListener('click',startTour);
$('#neuTourEnde').addEventListener('click',()=>endTour());

/* ---------- start page ---------- */
const row=(name,title,text,attributes)=>`<button type="button" class="n-reihe" ${attributes}>${icon(name)}<span>${title}${text?`<small>${text}</small>`:''}</span></button>`;
let startMarkup='';
// Signed-in admins get their own menu item with the same number as the Admin row under Infos.
const adminCount=$('#drawerAdminCount'),adminTab=$('#neuAdminTab'),adminBoard=$('#adminDashboard');
function renderAdminTab(){
  const badge=adminTab.querySelector('.n-zahl');
  adminTab.hidden=adminBoard.hidden;
  if(badge.textContent!==adminCount.textContent)badge.textContent=adminCount.textContent;
  badge.hidden=adminCount.hidden;badge.setAttribute('aria-label',adminCount.getAttribute('aria-label')||'');
}
const adminWatch=new MutationObserver(renderAdminTab);
adminWatch.observe(adminCount,{childList:true,characterData:true,subtree:true,attributes:true});
adminWatch.observe(adminBoard,{attributes:true,attributeFilter:['hidden']});
renderAdminTab();
function renderStart(){
  const now=phase(),n=stands.length;
  const date=new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(marketDay).replace('. ','.\u00a0');
  const days=Math.round((marketDay-new Date(new Date().setHours(0,0,0,0)))/864e5);
  const join=registrationOpen===true?'<button type="button" class="n-knopf" data-zu="anmeldung" data-ansicht-neu="reg">Stand anmelden</button>':'';
  const look=n?`<button type="button" class="n-knopf${join?' n-weiss':''}" data-zu="karte">Stände ansehen</button>`:'';
  const hero={
    offen:['Dorf&shy;flohmarkt Dudenhofen','',join+look],
    vor:[days===1?'Morgen ist Flohmarkt!':`Noch<br>${days} Tage`,`${date},<br>10 bis 16 Uhr`,join+look],
    tag:['Heute ist Flohmarkt!',`${n?`${count(n,'Hof','Höfe')}, `:''}10 bis 16 Uhr`,'<button type="button" class="n-knopf" data-zu="karte">Zur Karte</button>'],
    nach:['Schön war’s!',surveyOpen===true?'Welche Schulnote gibst du?':'Danke an alle!',
      surveyOpen===true?`<div class="n-noten" role="group" aria-label="Schulnote von eins bis sechs">${[1,2,3,4,5,6].map(value=>`<button type="button" data-note="${value}">${value}</button>`).join('')}</div><p class="n-skala"><span>sehr gut</span><span>ungenügend</span></p>`:''],
  }[now];
  const infos=(surveyOpen===true&&now!=='nach'?row('sprech','Nachbefragung','','data-zu="nachbefragung"'):'')+row('info','Regeln und Infos','','data-zu="hinweise"');
  // Only for newcomers: gone as soon as something is remembered.
  const guide=n&&now!=='nach'&&!favorites.length?'<h2 class="n-abschnitt">So geht’s</h2><ol class="n-anleitung"><li>Stand auf der Karte antippen</li><li>Mit dem Stern merken</li><li>Deinen Rundweg ablaufen</li></ol>':'';
  const rows=(guide?row('film','Kurzes Video ansehen','','data-video="besucher-1"'):'')+infos;
  const markup=`<div class="n-held"><div class="n-org"><img src="ovd-logo.png" alt="">${now==='offen'?'Ortsverein Dudenhofen':'<span class="n-eng">Dorfflohmarkt Dudenhofen</span><span class="n-weit">Ortsverein Dudenhofen</span>'}</div><div class="n-gesicht">${smiley}</div><h1>${hero[0]}</h1>${hero[1]?`<p>${hero[1]}</p>`:''}${hero[2]?`<div class="n-helden-knoepfe">${hero[2]}</div>`:''}</div><div class="n-inhalt">${guide}<div class="n-reihen">${rows}</div></div>`;
  if(markup!==startMarkup){startMarkup=markup;$('#neuStart').innerHTML=markup}
}
setInterval(renderStart,60000);

/* ---------- join: overview, registration in three steps, existing panels ---------- */
const join=$('#page-anmeldung'),shell=join.querySelector('.form-shell'),form=$('#registrationForm');
const panels={reg:'#registrationPanel',edit:'.stand-edit-panel',photo:'.stand-photo-panel',weg:'details:has(#withdrawalForm)'};
const steps=[['Wo ist dein Stand?',''],['Was gibt es bei dir?','Tippe alles an, was passt.'],['Wer bist du?','Das sieht nur der Ortsverein.']];
for(const input of $$('#page-anmeldung .category-options input[name="category"]')){const label=input.nextElementSibling;if(label)label.textContent=shortCategory(input.value,false)}
for(const group of $$('#page-anmeldung .category-group')){group.open=true;const title=group.querySelector('summary');title.tabIndex=-1;title.addEventListener('click',event=>event.preventDefault())}
const stepBoxes=steps.map((_,index)=>{const box=document.createElement('div');box.className='n-schritt';box.dataset.schritt=index+1;return box});
const preview=document.createElement('div');preview.className='n-vorschau';
{
  const names=form.querySelector('[name="firstName"]').closest('.form-row'),mail=form.querySelector('[name="email"]').closest('label'),address=form.querySelector('.address-row');
  const next=text=>{const button=document.createElement('button');button.type='button';button.className='n-knopf';button.dataset.weiter='';button.textContent=text;return button};
  stepBoxes[0].append(address,next('Weiter'));
  stepBoxes[1].append(...form.querySelectorAll('.category-title,.category-group,.food-fieldset'),next('Weiter'));
  stepBoxes[2].append(preview,names,mail,...form.querySelectorAll('.consent,.submit-button,.privacy-note'));
  form.prepend(...stepBoxes);
  form.querySelector('.submit-button').textContent='Anmeldung absenden';
  form.querySelector('[name="firstName"]').autocomplete='given-name';form.querySelector('[name="lastName"]').autocomplete='family-name';
}
let step=1,view='';
for(const mark of $$('label>.required-note')){ // Keep the mark on the same line as its label.
  const text=mark.previousSibling;if(text?.nodeType!==3)continue;
  const line=document.createElement('span');mark.before(line);line.append(text,mark);
}
{
  const lost='Bestätigung verloren? <a href="mailto:flohmarkt@dudenhofen.org">flohmarkt@dudenhofen.org</a>';
  for(const name of ['edit','weg']){const text=shell.querySelector(`${panels[name]}>p`);if(text)text.innerHTML=lost}
}
function stepValid(number){
  if(registrationSubmitted)return true;
  const box=stepBoxes[number-1];
  if(number===2&&!box.querySelector('[name="category"]:checked')&&!box.querySelector('[name="otherOffer"]').value.trim()){
    toast('Bitte wähle mindestens ein Angebot aus.');box.querySelector('[name="category"]').focus();return false;
  }
  for(const field of box.querySelectorAll('input,textarea'))if(!field.disabled&&!field.checkValidity()){field.reportValidity();return false}
  return true;
}
function renderPreview(){
  const data=new FormData(form),other=String(data.get('otherOffer')||'').trim();
  const stand={address:localStandAddress(data.get('address')),categories:[...data.getAll('category'),...(other?[other]:[])],food_available:data.get('foodAvailable'),food_description:data.get('foodDescription')};
  preview.innerHTML=`<p>So erscheint dein Stand:</p><b>${esc(streetAddress(stand.address))}</b><span>${esc(offers(stand))}</span>${food(stand)?`<span class="n-essen">${esc(food(stand))}</span>`:''}`;
}
function nextStep(){if(!stepValid(step))return;pushLayer({view:'reg',step:step+1});renderJoin();scrollTo(0,0);$('#neuMitTitel').focus({preventScroll:true})}
form.addEventListener('click',event=>{if(event.target.closest('[data-weiter]'))nextStep()});
// The note about a missing choice is outdated once something is chosen.
form.addEventListener('change',()=>$('#toast').classList.remove('show'));
form.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input')&&step<3){event.preventDefault();nextStep()}});
document.addEventListener('submit',event=>{
  if(event.target!==form||registrationSubmitted)return;
  const wrong=[1,2].find(number=>{const box=stepBoxes[number-1];return [...box.querySelectorAll('input,textarea')].some(field=>!field.disabled&&!field.validity.valid)||(number===2&&!box.querySelector('[name="category"]:checked')&&!box.querySelector('[name="otherOffer"]').value.trim())});
  if(step===3&&!wrong)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(wrong&&wrong!==step){history.replaceState({neu:{view:'reg',step:wrong}},'');renderJoin();stepValid(wrong)}else nextStep();
},true);
function renderJoin(){
  view=layer().view||'';const photo=shell.querySelector(panels.photo);
  if(view&&!panels[view]||view==='photo'&&(!photo||photo.hidden))view='';
  join.dataset.ansicht=view;
  for(const [name,selector] of Object.entries(panels)){const panel=shell.querySelector(selector);if(!panel)continue;panel.classList.toggle('n-aktiv',name===view);if(panel.open!==(name===view))panel.open=name===view}
  const wizard=view==='reg'&&!form.hidden&&!registrationSubmitted;
  step=wizard?Math.min(3,Math.max(1,layer().step||1)):1;
  stepBoxes.forEach((box,index)=>{box.hidden=index+1!==step});if(wizard&&step===3)renderPreview();
  $('#neuSchritte').hidden=!wizard;$('#neuSchritte').setAttribute('aria-label',`Schritt ${step} von 3`);$$('#neuSchritte i').forEach((mark,index)=>mark.classList.toggle('n-an',index<step));
  $('#neuMitZurueck').hidden=!view;
  const closed=registrationOpen===false;
  const [title,text]=view==='reg'?(registrationSubmitted?['Geschafft!','']:wizard?[steps[step-1][0],steps[step-1][1]]:['Stand anmelden',''])
    :{edit:['Stand ändern',''],photo:['Standfoto',''],weg:['Stand abmelden',''],'':['Mitmachen',registrationOpen===true&&!registrationSubmitted?'Melde deinen Stand in drei kurzen Schritten an.':'']}[view];
  $('#neuMitTitel').textContent=title;$('#neuMitText').textContent=text;$('#neuMitText').hidden=!text;
  const main=registrationSubmitted?'<button type="button" class="n-knopf" data-ansicht-neu="reg">Deine Bestätigung ansehen</button>'
    :registrationOpen===true?'<button type="button" class="n-knopf" data-ansicht-neu="reg">Stand anmelden</button>'
    :closed?`<div class="n-kasten"><b>Die Anmeldung ist geschlossen</b><p>Mit Anmeldecode vom Ortsverein geht es noch.</p><button type="button" class="n-knopf n-hell" data-ansicht-neu="reg">Anmeldecode eingeben</button></div>`
    :'<div class="n-kasten"><b>Die Anmeldung ist gerade nicht erreichbar</b><p>Bitte später noch einmal versuchen.</p></div>';
  $('#neuMitStart').innerHTML=main+`<div class="n-reihen">${photo&&!photo.hidden?row('foto','Standfoto hochladen','','data-ansicht-neu="photo"'):''}${row('stift','Stand ändern','','data-ansicht-neu="edit"')}${row('x','Stand abmelden','','data-ansicht-neu="weg"')}${row('info','Regeln und Infos','','data-zu="hinweise"')}</div>`;
  $('#neuMitStart').hidden=Boolean(view);
  for(const label of shell.querySelectorAll('label'))for(const node of [label,...label.children].flatMap(part=>[...part.childNodes]))if(node.nodeType===3&&node.data.includes('Persönliche Lösch-/Abmeldephrase'))node.data=node.data.replace('Persönliche Lösch-/Abmeldephrase','Abmeldephrase');
}
$('#neuMitZurueck').addEventListener('click',()=>{if(layer().view)history.back();else renderJoin()});
const baseRegistration=renderRegistrationAvailability;
// After sending, only one entry keeps the confirmation. Going back skips the finished form steps.
let confirmed=false;
const oldStep=()=>registrationSubmitted&&layer().view==='reg'&&!layer().sent;
window.renderRegistrationAvailability=function(){
  if(registrationSubmitted&&!confirmed){confirmed=true;if(oldStep())history.replaceState({neu:{view:'reg',sent:true}},'')}
  baseRegistration();renderJoin();renderStart();if(registrationSubmitted)setTimeout(()=>{
    // The phrase is shown only once, so the confirmation comes before the way to the map.
    const map=$('#backToMap'),receipt=form.querySelector('.success-state>div');
    if(map&&receipt){map.before(receipt);map.textContent='Zur Karte'}
    scrollTo(0,0);renderJoin();
  },0);
};
const baseSurvey=renderSurveyAvailability;
window.renderSurveyAvailability=function(){baseSurvey();renderStart()};
// stand-photos.js adds its panel later and shows it only on the market day.
new MutationObserver(()=>{const panel=shell.querySelector(panels.photo);if(Boolean(panel&&!panel.hidden)!==photoShown){photoShown=!photoShown;renderJoin()}}).observe(shell,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
let photoShown=false;

/* ---------- admin: overview by task, every area on its own page ---------- */
// The panels, buttons and messages are those of app.js. They are only moved and shown one at a time.
const board=$('#adminDashboard'),host=document.createElement('div'),overview=document.createElement('div'),areas=document.createElement('div');
const panelOf=selector=>$(selector).closest('details');
const AREAS={
  anmeldungen:['Neue Anmeldungen',['#pendingRegistrationsPanel'],'mit','#pendingRegistrationsCount'],
  aenderungen:['Standänderungen',['#standEditAdminPanel'],'stift','#standEditCount'],
  abmeldungen:['Abmeldungen',['#withdrawalRequests'],'x','#withdrawalCount'],
  fotos:['Standfotos',['#standPhotoAdminPanel'],'foto','#standPhotoCount'],
  pruefen:['Karte und Angaben prüfen',['#geocodingReportList','#qualityReport'],'karte','#geocodingReportCount,#qualityIssueCount'],
  staende:['Alle Stände',['#adminPublishedStands'],'suche'],
  eintragen:['Stand eintragen',['#adminManualFormHost'],'plus'],
  code:['Anmeldecode erzeugen',['#lateTokenAdmin'],'code'],
  papierkorb:['Papierkorb',['#recycleBinList'],'tonne'],
  termin:['Termin und Countdown',['#eventDateForm'],'tag'],
  drucken:['Listen und Pläne',['#adminExportPanel'],'druck'],
  umfrage:['Ergebnisse der Nachbefragung',['#adminSurveyResults'],'sprech'],
  protokoll:['Aktionsprotokoll',['#auditLogList'],'uhr'],
  saison:['Saison abschließen',['#deleteAllConfirmation'],'x'],
};
const TASKS=['anmeldungen','aenderungen','abmeldungen','fotos','pruefen'];
const SWITCHES={
  anmeldung:['Anmeldung','stift','#registrationToggle','#registrationSettingsStatus',{'Neue Anmeldungen werden angenommen.':'geöffnet','Die Annahme neuer Anmeldungen ist ausgeschaltet.':'geschlossen'}],
  nachbefragung:['Nachbefragung','sprech','#surveyToggle','#surveySettingsStatus',{'Die Nachbefragung ist öffentlich geöffnet.':'geöffnet','Die Nachbefragung ist ausgeschaltet.':'geschlossen'}],
  app:['App','handy','#appActivityToggle','#appActivityStatus',{'Die öffentlichen App-Funktionen sind aktiv.':'für alle sichtbar','Die öffentlichen App-Funktionen sind pausiert. Der Adminbereich bleibt verfügbar.':'pausiert'}],
};
const areaRow=name=>`<button type="button" class="n-reihe${name==='saison'?' n-rot':''}" data-bereich="${name}">${icon(AREAS[name][2])}<span>${AREAS[name][0]}<small hidden></small></span><b class="n-zahl" hidden></b></button>`;
const switchRow=name=>`<div class="n-reihe n-schalter" data-schalter="${name}">${icon(SWITCHES[name][1])}<span>${SWITCHES[name][0]}<small aria-hidden="true"></small></span></div>`;
const group=(title,id,content)=>`<section class="n-gruppe" id="${id}"><h2>${title}</h2><div>${content}</div></section>`;
overview.className='n-uebersicht';areas.className='n-bereiche';host.hidden=true;
overview.innerHTML=group('Zu erledigen','neuAufgaben',TASKS.map(areaRow).join('')+'<p class="n-fertig" hidden>Alles erledigt</p>')
  +group('Stände','neuStaende',['staende','eintragen','code','papierkorb'].map(areaRow).join(''))
  +group('Flohmarkt steuern','neuSteuern',areaRow('termin')+Object.keys(SWITCHES).map(switchRow).join(''))
  +group('Auswerten und drucken','neuAuswerten',['drucken','umfrage'].map(areaRow).join(''))
  +group('Verwaltung','neuVerwalten',['protokoll','saison'].map(areaRow).join(''));
for(const [name,area] of Object.entries(AREAS))for(const selector of area[1]){const panel=panelOf(selector);panel.dataset.bereich=name;areas.append(panel)}
for(const [name,[,,toggle,status]] of Object.entries(SWITCHES)){const line=overview.querySelector(`[data-schalter="${name}"]`);$(status).classList.add('n-unsichtbar');line.append($(toggle),$(status))}
{
  const guide=board.querySelector('.n-adminbuch'),logout=$('#adminLogout');
  guide.className='n-reihe n-adminbuch';guide.innerHTML=`${icon('buch')}<span>Admin-Handbuch (PDF)</span>`;
  overview.querySelector('[data-bereich="protokoll"]').after(guide);
  logout.textContent='Vom Adminbereich abmelden';overview.append(logout);
  // What is left are empty frames. app.js still writes into some of them.
  host.append(...board.childNodes);board.append(overview,areas,host);
}
$('#geocodingReportHeading').firstChild.data='Stände ohne Kartenposition ';
// Selecting several entries is the exception, so its controls stay out of the way until asked for.
for(const [panel,all] of [[panelOf('#adminApplications'),'#selectAllPending'],[panelOf('#adminPublishedStands'),'#selectAllPublished']]){
  const button=document.createElement('button');button.type='button';button.className='secondary-button n-mehrere';button.setAttribute('aria-pressed','false');button.textContent='Mehrere auswählen';
  panel.querySelector('.admin-list-controls').append(button);
  button.addEventListener('click',()=>{
    const on=panel.classList.toggle('n-auswahl');button.setAttribute('aria-pressed',String(on));button.textContent=on?'Auswahl beenden':'Mehrere auswählen';
    if(!on){$(all).checked=false;$(all).dispatchEvent(new Event('change'))}
  });
}
const set=(node,text)=>{if(node.textContent!==text)node.textContent=text};
const hide=(node,hidden)=>{if(node.hidden!==hidden)node.hidden=hidden};
const plain=text=>text.replace(/Einmalige[n]? Token/,'Token').replace(/Token/g,'Anmeldecode').replace(/Anmeldecode erzeugt\./,'Anmeldecode erzeugt.');
const number=selector=>{const parts=selector.split(',').map(one=>$(one)?.textContent.trim()||'–');return parts.every(part=>/^\d+$/.test(part))?parts.reduce((sum,part)=>sum+Number(part),0):null};
let area='',overviewScroll=0;
function renderAdminTasks(){
  let open=0,unknown=false;
  for(const name of TASKS){
    const line=overview.querySelector(`[data-bereich="${name}"]`),badge=line.querySelector('.n-zahl'),n=number(AREAS[name][3]);
    if(n===null)unknown=true;else open+=n;
    set(badge,n===null?'–':String(n));hide(badge,n===0);
    // The check of map and details also holds ignored notes, so it stays reachable without tasks.
    if(name==='pruefen'){const box=n===0?$('#neuStaende>div'):$('#neuAufgaben>div');if(line.parentNode!==box)n===0?box.append(line):box.querySelector('.n-fertig').before(line)}
    else hide(line,n===0);
  }
  hide($('.n-fertig'),unknown||open>0);
  const detail=(name,text)=>{const small=overview.querySelector(`[data-bereich="${name}"] small`);set(small,text);hide(small,!text)};
  const bin=number('#recycleBinCount'),answers=number('#surveyResponseCount');
  detail('staende',`${stands.length} veröffentlicht`);
  detail('code',registrationOpen===true?'nur bei geschlossener Anmeldung':'');
  detail('papierkorb',bin===null?'':bin?count(bin):'leer');
  detail('termin',`${new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'long',year:'numeric'}).format(marketDay)}, Countdown ${countdownVisible===true?'an':'aus'}`);
  detail('drucken','Standliste, Plan mit QR-Code, Excel');
  detail('umfrage',answers===null?'':count(answers,'Antwort','Antworten'));
  detail('saison','Alle Standdaten löschen');
  for(const [name,[,,,status,words]] of Object.entries(SWITCHES)){const text=$(status).textContent.trim();set(overview.querySelector(`[data-schalter="${name}"] small`),words[text]||text)}
  set($('#lateTokenAdminStatus'),plain($('#lateTokenAdminStatus').textContent));
  for(const card of $$('#adminApplications .admin-toolbar>div:not([data-neu])')){ // Address first, it decides about the release.
    card.dataset.neu='';const title=card.querySelector('h3'),mail=card.querySelector('a'),name=title.textContent,street=card.querySelector('p').textContent.split(' · ')[0];
    title.textContent=streetAddress(street);card.querySelector('p').replaceChildren(name+' · ',mail);
  }
  const waiting=number('#pendingRegistrationsCount');
  const head=board.hidden?'':area?(area==='anmeldungen'&&waiting?`${waiting} ${waiting===1?'wartet':'warten'} auf deine Freigabe`:''):unknown?'Aufgaben konnten nicht vollständig geladen werden':open?count(open,'offene Aufgabe','offene Aufgaben'):'';
  set($('#neuAdminText'),head);
}
function renderAdmin(){
  const wanted=board.hidden?'':layer().bereich||'',next=AREAS[wanted]?wanted:'',changed=next!==area;
  area=next;overview.hidden=Boolean(area);areas.hidden=!area;
  for(const panel of areas.children){const on=panel.dataset.bereich===area;panel.hidden=!on;if(panel.open!==on)panel.open=on}
  areas.classList.toggle('n-mehrteilig',Boolean(area)&&AREAS[area][1].length>1);
  $('#neuAdminZurueck').hidden=!area;set($('#neuAdminTitel'),area?AREAS[area][0]:'Admin');renderAdminTasks();
  if(changed)$('#toast').classList.remove('show');
  if(changed&&currentPage()==='admin')scrollTo({top:area?0:overviewScroll,behavior:'instant'});
}
function openArea(name){
  if(!area)overviewScroll=scrollY;
  if(area)history.replaceState({neu:{bereich:name}},'');else pushLayer({bereich:name});
  renderAdmin();const title=$('#neuAdminTitel');title.tabIndex=-1;title.focus({preventScroll:true});
}
overview.addEventListener('click',event=>{const line=event.target.closest('button[data-bereich]');if(line)openArea(line.dataset.bereich)});
$('#neuAdminZurueck').addEventListener('click',()=>history.back());
// A panel is a page now and must not fold up.
areas.addEventListener('click',event=>{const title=event.target.closest('summary');if(title?.parentNode.parentNode===areas)event.preventDefault()});
// "Adresse bearbeiten" in the report: app.js has already opened the form, only its page is missing.
areas.addEventListener('click',event=>{
  const button=event.target.closest('[data-geocode-edit]');if(!button)return;
  const edit=$$('.admin-stand-edit').find(node=>node.dataset.standId===button.dataset.geocodeEdit);if(!edit)return;
  openArea('staende');edit.scrollIntoView({block:'center'});edit.querySelector('[name="address"]').focus({preventScroll:true});
});
new MutationObserver(renderAdminTasks).observe(board,{childList:true,characterData:true,subtree:true});
new MutationObserver(()=>{if(board.hidden&&layer().bereich)history.replaceState(null,'');renderAdmin()}).observe(board,{attributes:true,attributeFilter:['hidden']});

/* ---------- navigation ---------- */
function route(){
  const page=currentPage();
  document.body.dataset.seite=page;
  $$('.page').forEach(node=>node.classList.toggle('active',node.id===`page-${page}`));
  $$('[data-page]').forEach(node=>{const on=node.dataset.page===page||(page==='hinweise'&&node.dataset.page==='start'&&!wide.matches);node.classList.toggle('active',on);if(node.matches('.n-tab'))on?node.setAttribute('aria-current','page'):node.removeAttribute('aria-current')});
  const notice=$('#dataFreshnessNotice');page==='karte'?$('#neuOben').append(notice):$('main').before(notice);
  if(page==='anmeldung')renderJoin();
  if(page==='admin')renderAdmin();
  if(page==='karte'){
    setSheet(sheet);if(townMap)requestAnimationFrame(()=>{townMap.invalidateSize({pan:false});applyStartupMapView()});
    const id=layer().stand;if(id&&id!==openId)showStand(id);else if(!id&&openId)closeStand();
  }
  if(page==='hinweise')refreshPendingApplicationCount();
  renderAppActivity();
}
window.showPage=function(name){
  const page=PAGES.includes(name)?name:'start';navigated=true;
  if(currentPage()!==page)for(const back of $$('.n-heim'))back.hidden=false;
  if(currentPage()===page&&location.hash){
    if(history.state)history.pushState(null,'');
    if(page==='admin')refreshAdmin();if(page==='anmeldung')loadEventSettings();
  }else location.hash=page; // The hashchange listeners of app.js load what the page needs.
  $('#toast').classList.remove('show');
  if(page!=='karte'){setSheet('peek')}
  route();scrollTo({top:0,behavior:'instant'});
  const title=$(`#page-${page} h1`);if(title){title.tabIndex=-1;title.focus({preventScroll:true})}
};
addEventListener('hashchange',route);addEventListener('popstate',()=>{navigated=true;if(oldStep())history.back();else route()});
wide.addEventListener('change',()=>{setSheet('peek');route()});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&openId&&!$('dialog[open]'))leaveStand()});
document.addEventListener('click',event=>{
  const node=event.target.closest('button,a');if(!node)return;const data=node.dataset;
  if(data.merk)toggleFavorite(data.merk);
  else if(data.stand)openStand(data.stand);
  else if(data.besucht)toggleVisited(data.besucht);
  else if('zuDetail' in data)leaveStand();
  else if('alles' in data){resetFilters();renderStands()}
  else if(data.note){const field=$(`#surveyForm [name="rating"][value="${data.note}"]`);if(field)field.checked=true;showPage('nachbefragung')}
  else if(data.zu||data.ansichtNeu){
    if(data.zu)showPage(data.zu);
    if(data.ansichtNeu){pushLayer({view:data.ansichtNeu,sent:registrationSubmitted});renderJoin();scrollTo(0,0);$('#neuMitTitel').focus({preventScroll:true})}
  }
});

/* ---------- explainer videos (loaded only when opened, never stored for offline use) ---------- */
const film=$('#videoDialog'),player=$('#videoDialog video'),filmError=$('#videoDialog p');
for(const back of $$('.n-heim'))back.addEventListener('click',()=>history.back());
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-video]');if(!button)return;
  $('#videoTitel').textContent=button.textContent.trim();filmError.hidden=true;player.hidden=false;
  player.src=`videos/${button.dataset.video}.mp4`;film.showModal();player.play().catch(()=>{});
});
player.addEventListener('error',()=>{if(player.hasAttribute('src')){filmError.hidden=false;player.hidden=true}});
$('#videoZu').addEventListener('click',()=>film.close());
film.addEventListener('click',event=>{if(event.target===film)film.close()});
film.addEventListener('close',()=>{if(film.open)return;player.pause();player.removeAttribute('src');player.load()});

/* ---------- state of the event ---------- */
const baseActivity=renderAppActivity,offBox=$('#appUnavailable'),offText=offBox.querySelector('p').innerHTML.replace('Die öffentlichen App-Funktionen sind pausiert. ',''),retry=document.createElement('button');
retry.type='button';retry.className='n-knopf';retry.textContent='Erneut versuchen';offBox.append(retry);
retry.addEventListener('click',()=>{retry.disabled=true;Promise.allSettled([loadEventSettings(),loadPublishedStands()]).then(()=>{retry.disabled=false})});
window.renderAppActivity=function(){
  baseActivity();
  // Without any answer from the server the app is not paused, it just has no connection.
  // Admins enter through Infos. Only a paused app hides Infos, so the footer link then stays as the way back in.
  document.body.classList.toggle('n-pause',appActive===false);
  const next=phase()==='vor'?`Der nächste ist am ${new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'long',year:'numeric'}).format(marketDay).replace('. ','.\u00a0')}. `:'';
  const lost=appActive===null;offBox.classList.toggle('n-ohne-netz',lost);
  offBox.querySelector('p').innerHTML=lost?'Das Internet ist langsam oder unterbrochen. Die App versucht es von selbst weiter.':next+offText;
  offBox.querySelector('h1').textContent=lost?'Noch keine Verbindung':'Der Dorfflohmarkt macht gerade Pause';
  if(!known)$('#appUnavailable').hidden=true;
  $('#neuLaden').hidden=known||currentPage()==='admin';
};
const baseSettings=applyEventSettings;
window.applyEventSettings=function(...values){
  known=true;baseSettings(...values);renderStands();
  // On the market day the map is what people need first.
  if(appActive===true&&!navigated&&!location.hash&&phase()==='tag'){navigated=true;history.replaceState(null,'','#karte');route()}
};
const baseDate=setMarketDate;
window.setMarketDate=function(value){const result=baseDate(value);renderStart();return result};

setSheet('peek');renderFilterSelection();renderStands();renderJoin();route();
if(location.hash==='#anmeldung')loadEventSettings();
// A remembered admin session can start loading before stand-edit.js and stand-photos.js are there. Fetch those two counts then.
addEventListener('load',()=>{
  if($('#adminDashboard').hidden)return;
  const missing=id=>!/^\d+$/.test($(id)?.textContent.trim()||'');
  if(missing('#standEditCount'))loadStandEdits();
  if(missing('#standPhotoCount'))window.DorfStandPhotos?.loadAdmin();
});
})();
