export const PPQ = 480;
export const MAX_TICK = 0x0fffffff;
export const uid = () => crypto.randomUUID();
export const track = (name='Piano',channel=0) => ({id:uid(),name,channel,program:0,gain:.7,pan:0,mute:false,solo:false,clips:[],controls:[]});
export const clip = (name='Clip',start=0,length=PPQ*4) => ({id:uid(),name,start,length,notes:[]});
export const note = (pitch,start,length,velocity=90) => ({id:uid(),pitch,start,length,velocity});
export const project = () => ({
  format:'motifetti-midi',version:1,title:'Untitled sequence',
  tempos:[{tick:0,microseconds:500000}],meters:[{tick:0,beats:4,unit:4}],
  tracks:[{...track(),clips:[clip()]}]
});

export function example() {
  const song=project();
  song.title='After hours';
  const keys=song.tracks[0];
  keys.clips[0].notes=[60,64,67,71,62,65,69,72].map((pitch,i)=>note(pitch,i*240,215,[87,73,81,76][i%4]));
  const bass=track('Bass',1);
  bass.program=33;
  bass.clips=[{...clip('Bass line'),notes:[36,36,38,43].map((pitch,i)=>note(pitch,i*480,420,83))}];
  song.tracks.push(bass);
  return song;
}

export function validate(song) {
  const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  const ids=new Set();
  const require=(condition,message)=>{if(!condition) throw new Error(message);};
  const unique=item=>{
    require(typeof item.id==='string' && item.id.length && !ids.has(item.id),'Invalid project identity.');
    ids.add(item.id);
  };
  const validTick=n=>integer(n,0,MAX_TICK);
  require(song?.format==='motifetti-midi'&&song.version===1&&typeof song.title==='string','Choose a MIDI Studio project.');
  require(Array.isArray(song.tracks)&&song.tracks.length&&song.tracks.length<=128,'Use 1–128 MIDI tracks.');
  require(song.tempos?.[0]?.tick===0 && song.meters?.[0]?.tick===0,'Tempo and meter must begin at tick zero.');
  for(const [map,valid] of [[song.tempos,item=>integer(item.microseconds,1,0xffffff)],
    [song.meters,item=>integer(item.beats,1,32)&&[1,2,4,8,16,32,64].includes(item.unit)]]) {
    let previous=-1;
    for(const item of map) {
      require(validTick(item.tick)&&item.tick>previous&&valid(item),'Invalid tempo or meter change.');
      previous=item.tick;
    }
  }
  for(const part of song.tracks) {
    unique(part);
    require(typeof part.name==='string'&&integer(part.channel,0,15)&&integer(part.program,0,127)&&
      Number.isFinite(part.gain)&&part.gain>=0&&part.gain<=1&&Number.isFinite(part.pan)&&Math.abs(part.pan)<=1,
      'Invalid MIDI track settings.');
    for(const item of part.clips) {
      unique(item);
      require(typeof item.name==='string'&&validTick(item.start)&&integer(item.length,1,MAX_TICK)&&
        validTick(item.start+item.length),'Invalid clip duration.');
      for(const n of item.notes) {
        unique(n);
        require(integer(n.pitch,0,127)&&integer(n.velocity,1,127)&&validTick(n.start)&&integer(n.length,1,item.length)&&
          n.start+n.length<=item.length,'A note falls outside its clip.');
      }
    }
    for(const control of part.controls) {
      require(validTick(control.tick)&&(['controller','pitchBend','programChange'].includes(control.type)), 'Invalid MIDI automation.');
      if(control.type==='controller') require(integer(control.controllerType,0,127)&&integer(control.value,0,127),'Invalid controller value.');
      if(control.type==='pitchBend') require(integer(control.value,-8192,8191),'Invalid pitch bend.');
      if(control.type==='programChange') require(integer(control.programNumber,0,127),'Invalid program change.');
    }
  }
  return song;
}

export function clock(tempos) {
  let seconds=0;
  const segments=tempos.map((event,index)=>{
    if(index) {
      const previous=tempos[index-1];
      seconds+=(event.tick-previous.tick)*previous.microseconds/(PPQ*1e6);
    }
    return {tick:event.tick,seconds,rate:event.microseconds/(PPQ*1e6)};
  });
  return {
    secondsAt(tick) {const s=segments.findLast(s=>s.tick<=tick) ?? segments[0];return s.seconds+(tick-s.tick)*s.rate;},
    tickAt(at) {const s=segments.findLast(s=>s.seconds<=at) ?? segments[0];return s.tick+(at-s.seconds)/s.rate;}
  };
}

export function ticksLength(song) {
  let end=Math.max(1,song.tempos.at(-1).tick+1,song.meters.at(-1).tick+1);
  for(const part of song.tracks) {
    for(const item of part.clips) end=Math.max(end,item.start+item.length);
    for(const event of part.controls) end=Math.max(end,event.tick+1);
  }
  return end;
}

export function transform(notes, operation, amount, grid, random=Math.random) {
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  for(const n of notes) {
    if(operation==='transpose') n.pitch=clamp(n.pitch+amount,0,127);
    if(operation==='velocity') n.velocity=clamp(Math.round(n.velocity*amount/100),1,127);
    if(operation==='quantize') n.start=Math.round(n.start/grid)*grid;
    if(operation==='humanize') n.start=clamp(n.start+Math.round((random()*2-1)*Math.abs(amount)),0,MAX_TICK-n.length);
  }
}

export function spreadChord(notes,grid) {
  [...notes].sort((a,b)=>a.start-b.start||a.pitch-b.pitch).forEach((n,index,list)=>{
    n.start=(index?list[0].start:n.start)+index*grid;
    n.length=Math.min(n.length,grid);
  });
}

export function stackChord(source,intervals) {
  return intervals.filter(interval=>source.pitch+interval<=127).map(interval=>note(source.pitch+interval,source.start,source.length,source.velocity));
}

export const pitchName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1);
