import {clock,PPQ,ticksLength} from './model.js';

export function drawArrangement(host,song,selected,choose,seek,move) {
  const time=clock(song.tempos);
  const length=Math.max(PPQ*8,ticksLength(song));
  host.replaceChildren();
  const makeRow=name=>{
    const row=document.createElement('div'), label=document.createElement('span'), lane=document.createElement('div');
    row.className='studio-lane';lane.className='studio-regions';label.textContent=name;
    row.append(label,lane);host.append(row);
    return lane;
  };
  const ruler=makeRow('Beat');
  const scrub=document.createElement('input');
  scrub.type='range';scrub.min=0;scrub.max=length;scrub.step=1;scrub.value=0;
  scrub.setAttribute('aria-label','Arrangement playhead');
  scrub.oninput=()=>seek(Number(scrub.value));ruler.append(scrub);
  for(let i=0;i<8;i++) {
    const mark=document.createElement('small');
    mark.textContent=String(1+Math.round(i*length/8/PPQ*10)/10);
    mark.style.left=i*12.5+'%';
    ruler.append(mark);
  }
  function block(lane,name,start,end,active,onClick,audio,entry) {
    const button=document.createElement('button');
    button.type='button';button.className='studio-region'+(audio?' audio':'');
    button.style.left=100*start/length+'%';button.style.width=100*(end-start)/length+'%';
    button.setAttribute('aria-label',name+' at beat '+(1+start/PPQ));button.setAttribute('aria-pressed',active);
    button.title=button.getAttribute('aria-label');
    let drag,shifted=false;
    button.onpointerdown=e=>{
      if(e.button!==0)return;shifted=false;drag={x:e.clientX,id:e.pointerId};
      button.setPointerCapture(e.pointerId);
    };
    const delta=e=>Math.round((e.clientX-drag.x)/lane.clientWidth*length);
    button.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      if(Math.abs(e.clientX-drag.x)>5) shifted=true;
      if(shifted)button.style.left=100*Math.max(0,start+delta(e))/length+'%';
    };
    button.onpointerup=e=>{
      if(!drag)return;
      const tick=start+delta(e);drag=null;
      if(shifted)move(entry,tick);
    };
    button.onpointercancel=()=>{drag=null;button.style.left=100*start/length+'%';};
    button.onclick=()=>{if(!shifted)onClick();shifted=false;};
    button.onkeydown=e=>{
      if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault();move(entry,start+(e.key==='ArrowLeft'?-PPQ:PPQ));
      }
    };
    const caption=document.createElement('span');caption.textContent=name;button.append(caption);
    const graph=document.createElement('canvas');graph.width=320;graph.height=32;button.append(graph);
    lane.append(button);
    return graph.getContext('2d');
  }
  for(const [index,track] of song.tracks.entries()) {
    const lane=makeRow(track.name);lane.style.setProperty('--region-color',['#d4b5df','#94cde1','#e4bb87','#a9d2a4'][index%4]);
    for(const clip of track.clips) {
      const ctx=block(lane,clip.name,clip.start,clip.start+clip.length,selected===clip.id,()=>choose(track,clip),false,clip);
      ctx.fillStyle='#41335f';
      for(const n of clip.notes) ctx.fillRect(320*n.start/clip.length,28-(n.pitch%25),Math.max(2,320*n.length/clip.length),2.5);
    }
  }
  for(const region of song.audioRegions??[]) {
    const lane=makeRow(region.name);
    const ctx=block(lane,region.name,region.start,time.tickAt(time.secondsAt(region.start)+region.trimOut-region.trimIn),
      selected===region.id,()=>choose(null,region),true,region);
    ctx.fillStyle='#145955';
    const peaks=Array.isArray(region.peaks)?region.peaks:[];
    for(let x=0;x<320;x++) {
      const t=region.trimIn+(region.trimOut-region.trimIn)*x/320;
      const h=30*(peaks[Math.floor(t/region.duration*peaks.length)]||0);
      ctx.fillRect(x,16-h/2,1,Math.max(1,h));
    }
  }
}
