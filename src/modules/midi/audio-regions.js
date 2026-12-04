import {effectNode} from './effects.js';
import {clock,MAX_TICK,uid} from './model.js';

export function audioSession() {
  const buffers=new Map();
  async function decode(context,source) {
    if(!buffers.has(source)) {
      const pending=fetch(source).then(result=>result.arrayBuffer()).then(bytes=>context.decodeAudioData(bytes));
      buffers.set(source,pending);
      pending.catch(()=>buffers.delete(source));
    }
    return buffers.get(source);
  }
  async function add(context,blob,name,start) {
    const source=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob.slice(0,blob.size,(blob.type.split(';')[0]||'audio/wav').replace(/^application\/.*$/,'audio/wav')));
    });
    const buffer=await decode(context,source);
    const pcm=buffer.getChannelData(0);
    const peaks=Array.from({length:160},(_,index)=>{
      const from=Math.floor(index*pcm.length/160),end=Math.floor((index+1)*pcm.length/160);
      let peak=0;
      for(let i=from;i<end;i+=Math.max(1,Math.floor((end-from)/500))) peak=Math.max(peak,Math.abs(pcm[i]));
      return Math.min(1,peak);
    });
    return {id:uid(),name,start,source,duration:buffer.duration,trimIn:0,trimOut:buffer.duration,
      gain:.85,pan:0,fadeIn:0,fadeOut:0,mute:false,solo:false,peaks};
  }
  async function events(context,song) {
    const time=clock(song.tempos);
    const regions=song.audioRegions??[];
    const solo=regions.some(r=>r.solo)||song.tracks.some(t=>t.solo);
    return Promise.all(regions.filter(r=>!r.mute&&(!solo||r.solo)).map(async r=>{
      const at=time.secondsAt(r.start);
      return {...r,at,end:at+r.trimOut-r.trimIn,buffer:await decode(context,r.source)};
    }));
  }
  async function analyze(context,region,signal) {
    const length=region.trimOut-region.trimIn;
    if(length>600) throw new Error('Trim to ten minutes or less for pitch analysis.');
    const buffer=await decode(context,region.source);
    const offline=new OfflineAudioContext(1,Math.max(1,Math.ceil(length*8000)),8000);
    const source=offline.createBufferSource();source.buffer=buffer;source.connect(offline.destination);
    source.start(0,region.trimIn,length);
    const pcm=(await offline.startRendering()).getChannelData(0);
    signal.throwIfAborted();
    const worker=new Worker(new URL('./analysis-worker.js',import.meta.url),{type:'module'});
    try {
      return await new Promise((resolve,reject)=>{
        const cancel=()=>reject(new DOMException('Analysis cancelled','AbortError'));
        signal.addEventListener('abort',cancel,{once:true});
        worker.onmessage=e=>{signal.removeEventListener('abort',cancel);e.data.error?reject(new Error(e.data.error)):resolve(e.data);};
        worker.onerror=e=>{signal.removeEventListener('abort',cancel);reject(new Error(e.message));};
        worker.postMessage(pcm,[pcm.buffer]);
      });
    } finally {worker.terminate();}
  }
  return {add,events,analyze,prune(regions) {
    const active=new Set(regions.map(r=>r.source));
    for(const key of buffers.keys()) if(!active.has(key)) buffers.delete(key);
  }};
}

export function scheduleRegion(context,region,output,at,until,elapsed) {
  const source=context.createBufferSource(),gain=context.createGain();
  const pan=context.createStereoPanner?.();
  const duration=region.trimOut-region.trimIn;
  const level=t=>region.gain*Math.min(1,region.fadeIn?t/region.fadeIn:1,region.fadeOut?(duration-t)/region.fadeOut:1);
  source.buffer=region.buffer;
  gain.gain.setValueAtTime(level(elapsed),at);
  const end=elapsed+until-at;
  const cross=duration*region.fadeIn/(region.fadeIn+region.fadeOut||1);
  const points=[region.fadeIn,duration-region.fadeOut,cross].filter(t=>t>elapsed&&t<end).sort((a,b)=>a-b);
  for(const t of [...points,end]) gain.gain.linearRampToValueAtTime(Math.max(0,level(t)),at+t-elapsed);
  const chain=(region.effects??[]).map(kind=>effectNode(context,kind));
  let tail=source;
  for(const node of chain) {tail.connect(node);tail=node;}
  tail.connect(gain);
  if(pan) {pan.pan.value=region.pan;gain.connect(pan).connect(output);}
  else gain.connect(output);
  source.start(at,region.trimIn+elapsed,until-at);
  source.onended=()=>{source.disconnect();for(const node of chain) node.disconnect();gain.disconnect();pan?.disconnect();};
  return source;
}
