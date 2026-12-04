// Render the complete visible part selection, including systems outside the viewport.
export async function scoreImage(sdk,api,format) {
  const settings=new sdk.Settings();
  settings.core.useWorkers=false;
  settings.core.enableLazyLoading=false;
  settings.core.engine='svg';
  settings.display.scale=1;
  settings.display.padding=[28,24,28,24];
  const renderer=new sdk.rendering.ScoreRenderer(settings);
  renderer.width=1100;
  let width=1100,height=0;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  const append=part=>{
    if(typeof part.renderResult!=='string'||!part.renderResult.includes('<svg'))return;
    const fragment=new DOMParser().parseFromString(part.renderResult,'image/svg+xml').documentElement;
    if(fragment.localName!=='svg') throw new Error('The score image could not be rendered.');
    fragment.setAttribute('x',part.x);fragment.setAttribute('y',part.y);
    fragment.setAttribute('overflow','visible');svg.append(fragment);
    width=Math.max(width,part.x+part.width);height=Math.max(height,part.y+part.height);
  };
  try {
    renderer.partialRenderFinished.on(append);
    renderer.renderFinished.on(append);
    renderer.renderScore(api.score,api.tracks.map(t=>t.index));
  } finally {renderer.destroy();}
  if(!height) throw new Error('Open a score before exporting an image.');
  width=Math.ceil(width);height=Math.ceil(height);
  svg.setAttribute('width',width);svg.setAttribute('height',height);svg.setAttribute('viewBox','0 0 '+width+' '+height);
  const response=await fetch(new URL('vendor/alphatab/font/Bravura.woff2',document.baseURI));
  if(!response.ok) throw new Error('The score font is unavailable.');
  const font=await new Promise((resolve,reject)=>{
    const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    response.blob().then(b=>r.readAsDataURL(b),reject);
  });
  const style=document.createElementNS(ns,'style');
  style.textContent='@font-face{font-family:alphaTab;src:url('+font+') format("woff2")}.at{font-family:alphaTab;font-size:36px}.at-surface-svg text{white-space:pre}';
  const paper=document.createElementNS(ns,'rect');paper.setAttribute('width','100%');paper.setAttribute('height','100%');paper.setAttribute('fill','white');
  svg.prepend(style,paper);
  const vector=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'});
  if(format==='svg') return vector;
  const scale=Math.min(2,8192/height,8192/width);
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
  const url=URL.createObjectURL(vector);
  try {
    const image=new Image();image.src=url;await image.decode();
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNG encoding failed.')),'image/png'));
  } finally {URL.revokeObjectURL(url);}
}
