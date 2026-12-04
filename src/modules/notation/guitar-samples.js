const cached=new WeakMap();
const names=new Set(['nylon','acoustic','clean','drive','bass']);
const secondsPerSample=2.5;

export async function loadGuitarSamples(context,notes) {
  if(!cached.has(context)) cached.set(context,new Map());
  const bank=cached.get(context);
  const required=new Set(notes.filter(note=>note.pluck&&!note.drum&&!note.dead).map(note=>note.sound).filter(name=>names.has(name)));
  const entries=await Promise.all([...required].map(async name=>{
    if(!bank.has(name)) {
      const url=new URL('sounds/guitar/'+name+'.wav',document.baseURI);
      bank.set(name,(async()=>{
        const response=await fetch(url,{signal:AbortSignal.timeout(2500)});
        if(!response.ok) throw new Error('Guitar samples could not be loaded.');
        return context.decodeAudioData(await response.arrayBuffer());
      })().catch(()=>{
        bank.delete(name);
        return undefined;
      }));
    }
    return [name,await bank.get(name)];
  }));
  return new Map(entries.filter(([,buffer])=>buffer));
}

export function sampledGuitar(context,bank,note) {
  const buffer=bank?.get(note.sound);
  if(!buffer||note.drum||note.dead||note.slide?.startsWith('scrape')) return null;
  const base=note.sound==='bass'?28:40;
  const index=Math.max(0,Math.min(7,Math.round((note.midi-base)/6)));
  const source=context.createBufferSource();
  source.buffer=buffer;
  source.playbackRate.value=2**((note.midi-base-index*6)/12);
  return {source,offset:index*secondsPerSample,duration:secondsPerSample-.001};
}
