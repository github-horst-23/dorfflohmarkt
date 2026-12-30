export function cropRectangle(width,height,zoom=1,x=50,y=50){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw new Error('INVALID_IMAGE');
 zoom=Math.max(1,Math.min(3,Number(zoom)||1));x=Math.max(0,Math.min(100,Number(x)||0));y=Math.max(0,Math.min(100,Number(y)||0));
 const ratio=4/3,baseWidth=Math.min(width,height*ratio),w=baseWidth/zoom,h=w/ratio;
 return {x:(width-w)*x/100,y:(height-h)*y/100,width:w,height:h};
}
export function drawPhotoCrop(canvas,image,zoom,x,y){
 const rect=cropRectangle(image.width,image.height,zoom,x,y),context=canvas.getContext('2d');
 if(!context)throw new Error('CANVAS_UNAVAILABLE');
 context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
 context.drawImage(image,rect.x,rect.y,rect.width,rect.height,0,0,canvas.width,canvas.height);
}
export async function encodePhotoCrop(image,zoom,x,y){
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=960;drawPhotoCrop(canvas,image,zoom,x,y);
 for(const quality of [.84,.74,.64,.54]){
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
  if(blob&&blob.size<=500*1024)return blob;
 }
 throw new Error('FILE_TOO_LARGE');
}
