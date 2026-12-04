// Read the preset/instrument zones used by the bundled SONiVOX bank.
let bank;
function readBank(bytes) {
  const view=new DataView(bytes),u16=i=>view.getUint16(i,true),i16=i=>view.getInt16(i,true),u32=i=>view.getUint32(i,true);
  const text=(i,n)=>String.fromCharCode(...new Uint8Array(bytes,i,n)).replace(/\0.*$/,'');
  const chunks={};
  function scan(first,end) {
    for(let p=first;p+8<=end;) {
      const name=text(p,4),len=u32(p+4),start=p+8;
      if(start+len>end) throw new Error('Invalid bundled instrument bank.');
      if(name==='LIST') scan(start+4,start+len);else chunks[name]={start,len};
      p=start+len+(len%2);
    }
  }
  scan(12,bytes.byteLength);
  const records=(name,size,read)=>Array.from({length:chunks[name].len/size},(_,i)=>read(chunks[name].start+i*size));
  const presets=records('phdr',38,p=>({name:text(p,20),program:u16(p+20),bank:u16(p+22),bag:u16(p+24)}));
  const instruments=records('inst',22,p=>({bag:u16(p+20)}));
  const samples=records('shdr',46,p=>({start:u32(p+20),end:u32(p+24),loopA:u32(p+28),loopB:u32(p+32),
    rate:u32(p+36),root:view.getUint8(p+40),correction:view.getInt8(p+41)}));
  function zones(rows,bags,gens,link) {
    const starts=records(bags,4,p=>u16(p)),instructions=records(gens,4,p=>[u16(p),i16(p+2)]);
    return rows.slice(0,-1).map((row,index)=>{
      let global={};const local=[];
      for(let j=row.bag;j<rows[index+1].bag;j++){
        const settings=Object.fromEntries(instructions.slice(starts[j],starts[j+1]));
        if(settings[link]==null) global=settings;
        else local.push({...global,...settings});
      }
      return local;
    });
  }
  const layers=zones(instruments,'ibag','igen',53),patches=zones(presets,'pbag','pgen',41);
  const programs=new Map(presets.slice(0,-1).map((p,i)=>[p.bank+':'+p.program,patches[i]]));
  return {presets:presets.filter(p=>p.bank===0&&p.name!=='EOP').sort((a,b)=>a.program-b.program),samples,programs,layers,pcm:new Int16Array(bytes,chunks.smpl.start,chunks.smpl.len/2)};
}
const decoded=new WeakMap();
export async function loadInstruments() {
  bank??=fetch(new URL('vendor/alphatab/sonivox.sf2',document.baseURI)).then(async r=>{
    if(!r.ok) throw new Error('Instrument bank could not load.');
    return readBank(await r.arrayBuffer());
  }).catch(e=>{bank=null;throw e;});
  return bank;
}
const matches=(range,key)=>range==null||key>=(range&255)&&key<=(range>>>8&255);
export function instrumentVoice(context,bank,note,output,at,end) {
  const pitch=note.midi,velocity=note.velocity??90;
  const presets=bank.programs.get((note.drum!=null?'128:0':'0:'+note.program))??bank.programs.get('0:0');
  const cache=decoded.get(context)??new Map();decoded.set(context,cache);
  const voices=[];
  for(const p of presets) for(const z of bank.layers[p[41]]) {
    if(!matches(p[43],pitch)||!matches(z[43],pitch)||!matches(p[44],velocity)||!matches(z[44],velocity)) continue;
    const index=z[53],s=bank.samples[index];
    let buffer=cache.get(index);
    if(!buffer) {
      buffer=context.createBuffer(1,s.end-s.start,s.rate);
      const channel=buffer.getChannelData(0);
      for(let i=0;i<channel.length;i++) channel[i]=bank.pcm[s.start+i]/32768;
      cache.set(index,buffer);
    }
    const src=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner();
    const gen=(id,def=0)=>(z[id]??def)+(p[id]??0);
    src.buffer=buffer;
    const key=z[58]!=null&&z[58]>=0?z[58]:s.root;
    src.playbackRate.value=2**(((pitch-key)*gen(56,100)+100*gen(51)+gen(52)+s.correction)/1200);
    if((z[54]&1)&&s.loopB>s.loopA) {src.loop=true;src.loopStart=(s.loopA-s.start)/s.rate;src.loopEnd=(s.loopB-s.start)/s.rate;}
    const peak=note.gain*.5*10**(-gen(48)/200);
    const seconds=id=>Math.max(.002,Math.min(4,2**(gen(id,-12000)/1200)));
    const attack=Math.min(end,at+seconds(34)),decay=Math.min(end,attack+seconds(36));
    const sustain=peak*10**(-gen(37)/200);
    gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(peak,attack);
    gain.gain.linearRampToValueAtTime(sustain,decay);gain.gain.setValueAtTime(sustain,end);
    const release=seconds(38);
    gain.gain.linearRampToValueAtTime(0,end+release);
    pan.pan.value=Math.min(1,Math.max(-1,note.pan+gen(17)/500));
    src.connect(gain).connect(pan).connect(output);
    src.start(at);src.stop(end+release);
    src.onended=()=>{src.disconnect();gain.disconnect();pan.disconnect();};voices.push(src);
  }
  return voices;
}
