/* Public PDF exports. The caller supplies only the server's explicit public snapshot. */
(function(root){
'use strict';
const APP_URL='https://www.dorfflohmarkt-dudenhofen.de/';
const divider=[[8.35,49.31555],[8.365,49.3153],[8.38,49.31475],[8.395,49.31425],[8.41,49.3139]];
const collator=new Intl.Collator('de',{numeric:true,sensitivity:'base'});
function latitudeAt(lng){for(let i=1;i<divider.length;i++){const a=divider[i-1],b=divider[i];if(lng<=b[0])return a[1]+Math.max(0,Math.min(1,(lng-a[0])/(b[0]-a[0])))*(b[1]-a[1])}return divider.at(-1)[1]}
function validPosition(s){return typeof s.lat==='number'&&typeof s.lng==='number'&&Number.isFinite(s.lat)&&Number.isFinite(s.lng)&&s.lat>=49.29&&s.lat<=49.35&&s.lng>=8.34&&s.lng<=8.43}
function area(s){return validPosition(s)?(s.lat>=latitudeAt(s.lng)?'north':'south'):'unknown'}
function address(s){return String(s.address||'').replace(/,?\s*67373\s+Dudenhofen\s*$/i,'').trim()}
function prepare(snapshot){
 if(!Array.isArray(snapshot?.stands))throw new Error('Keine aktuellen Standdaten verfügbar.');
 return snapshot.stands.map(s=>({id:String(s.id),address:address(s),categories:Array.isArray(s.categories)?s.categories.map(String):[],food_available:s.food_available==='Ja',food_description:s.food_available==='Ja'?String(s.food_description||''):'' ,lat:s.lat,lng:s.lng})).sort((a,b)=>area(a).localeCompare(area(b))||collator.compare(a.address,b.address)||collator.compare(a.id,b.id)).map((s,i)=>({...s,number:i+1}));
}
function qr(pdf,x,y,size){const code=root.qrcode(0,'M');code.addData(APP_URL);code.make();const count=code.getModuleCount(),cell=size/(count+8);pdf.setFillColor(255);pdf.rect(x,y,size,size,'F');pdf.setFillColor(24,52,94);for(let r=0;r<count;r++)for(let c=0;c<count;c++)if(code.isDark(r,c))pdf.rect(x+(c+4)*cell,y+(r+4)*cell,cell+.01,cell+.01,'F')}
function header(pdf,title,snapshot){pdf.setTextColor(24,52,94);pdf.setFont('helvetica','bold');pdf.setFontSize(19);pdf.text(title,10,15);pdf.setFont('helvetica','normal');pdf.setFontSize(8);const when=new Date(snapshot.generated_at);pdf.text('Stand: '+when.toLocaleString('de-DE',{timeZone:'Europe/Berlin'})+' · Veranstaltung: '+String(snapshot.event_date||'nicht festgelegt'),10,22);pdf.setDrawColor(23,73,165);pdf.line(10,26,pdf.internal.pageSize.getWidth()-10,26)}
function footer(pdf,page,total){const h=pdf.internal.pageSize.getHeight(),w=pdf.internal.pageSize.getWidth();pdf.setFont('helvetica','normal');pdf.setFontSize(7);pdf.setTextColor(75);pdf.text(APP_URL,10,h-7);pdf.text(`${page} / ${total}`,w-10,h-7,{align:'right'});pdf.link(10,h-11,120,6,{url:APP_URL})}
function list(snapshot){const rows=prepare(snapshot),pdf=new root.jspdf.jsPDF({unit:'mm',format:'a4',compress:true});let y;
 const start=()=>{header(pdf,'Dorfflohmarkt – Standliste',snapshot);qr(pdf,177,6,23);y=36;pdf.setFontSize(8);pdf.setFont('helvetica','bold');pdf.text('Nr. / Bereich',10,y);pdf.text('Adresse / Angebote / Verpflegung',36,y);y+=6};start();let previous='';
 for(const row of rows){const group=area(row);if(group!==previous){if(y>262){pdf.addPage();start()}pdf.setFont('helvetica','bold');pdf.setFontSize(11);pdf.text(group==='north'?'Dudenhofen Nord':group==='south'?'Dudenhofen Süd':'Noch ohne zuordenbare Kartenposition',10,y);y+=7;previous=group}
 const body=[row.address,...(row.categories.length?[row.categories.join(' · ')]:[]),...(row.food_available?['Verpflegung: '+(row.food_description||'Ja')]:[])];pdf.setFont('helvetica','normal');pdf.setFontSize(8);const lines=body.flatMap(t=>pdf.splitTextToSize(t,162));const height=Math.max(9,lines.length*3.8+4);
 // Long entries flow across pages instead of being clipped.
 pdf.setFont('helvetica','bold');if(y>267){pdf.addPage();start()}pdf.text(String(row.number),10,y);pdf.setFont('helvetica','normal');
 for(let i=0;i<lines.length;i++){if(y>276){pdf.addPage();start();pdf.text(String(row.number)+' (Fortsetzung)',10,y)}pdf.text(lines[i],36,y);y+=3.8}y+=4;pdf.setDrawColor(220);pdf.line(10,y-2,200,y-2)
 }
 if(!rows.length){pdf.setFontSize(11);pdf.text('Derzeit keine veröffentlichten Stände.',10,y)}
 const count=pdf.getNumberOfPages();for(let i=1;i<=count;i++){pdf.setPage(i);footer(pdf,i,count)}return pdf;
}
function map(snapshot,images){
 if(!Array.isArray(images)||images.length!==2||images[0].area!=='north'||images[1].area!=='south'||images.some(image=>!image.url))throw new Error('Zwei vollständige Lageplan-Snapshots für Nord und Süd sind erforderlich.');
 const pdf=new root.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
 for(const [index,image] of images.entries()){
  if(index)pdf.addPage();header(pdf,'Dorfflohmarkt – Dudenhofen '+(image.area==='north'?'Nord':'Süd'),snapshot);qr(pdf,263,3,23);
  pdf.addImage(image.url,'JPEG',10,32,277,165);
  pdf.setFont('helvetica','normal');pdf.setFontSize(6);pdf.setTextColor(60);pdf.text(String(image.attribution||'Kartenausschnitt des Lageplans'),10,200,{maxWidth:277});footer(pdf,index+1,2);
 }return pdf;
}

root.DorfPublicDocuments={prepare,area,list,map};
})(typeof window!=='undefined'?window:globalThis);
