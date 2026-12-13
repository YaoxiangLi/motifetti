import {effects} from './effects.js';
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
  require(song?.format==='motifetti-midi'&&song.version===1&&typeof song.title==='string','Choose a Motifetti Studio project.');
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
  if(song.lyrics!==undefined) {
    require(Array.isArray(song.lyrics)&&song.lyrics.every((line,i)=>validTick(line?.tick)&&
      typeof line.text==='string'&&(!i||line.tick>=song.lyrics[i-1].tick)),'Invalid lyric timing.');
  }
  validateRegions(song.audioRegions??[]);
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
  const time=clock(song.tempos);
  for(const region of song.audioRegions??[]) end=Math.max(end,Math.ceil(time.tickAt(time.secondsAt(region.start)+region.trimOut-region.trimIn)));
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

function validateRegions(regions) {
  if(!Array.isArray(regions)) throw new Error('Invalid audio tracks.');
  const ids=new Set();
  for(const r of regions) {
    if(!r||typeof r.id!=='string'||ids.has(r.id)||typeof r.name!=='string'||
      !Number.isInteger(r.start)||r.start<0||r.start>=MAX_TICK||
      ![r.duration,r.trimIn,r.trimOut,r.gain,r.pan,r.fadeIn,r.fadeOut].every(Number.isFinite)||
      r.duration<=0||r.trimIn<0||r.trimOut>r.duration||r.trimOut<=r.trimIn||
      r.gain<0||r.gain>2||Math.abs(r.pan)>1||r.fadeIn<0||r.fadeOut<0||
      typeof r.source!=='string'||!/^data:audio\/[\w.+-]+;base64,[A-Za-z0-9+/=]+$/.test(r.source))
      throw new Error('Invalid audio region, source or mix settings.');
    if(r.effects&&(!Array.isArray(r.effects)||r.effects.length>16||r.effects.some(k=>!Object.hasOwn(effects,k)))) throw new Error('Unsupported audio effect chain.');
    ids.add(r.id);
  }
}

export function studioDemo() {
  const s=project();
  s.title='Night train';s.tempos[0].microseconds=600000;
  const keys=s.tracks[0],bass=track('Electric bass',1),kit=track('Drum kit',9),lead=track('Vibraphone',2);
  keys.name='Electric piano';keys.program=4;keys.clips=[];
  bass.program=33;lead.program=11;lead.pan=.15;kit.gain=.68;
  for(let bar=0;bar<8;bar++) {
    const start=bar*PPQ*4,root=[48,53,45,43][bar%4],third=bar%4===2?3:4;
    const chord=clip(['Cmaj7','Fmaj7','Am7','G7'][bar%4],start);
    for(const t of [0,720,1440]) for(const interval of [0,third,7,bar%4<2?11:10]) chord.notes.push(note(root+interval,t,360,t?60:78));
    keys.clips.push(chord);
    if(bar%2===0) {
      const c=clip('Walking bass',start,PPQ*8);
      for(let i=0;i<8;i++) c.notes.push(note([48,53,45,43][(bar+Math.floor(i/4))%4]-12+[0,0,7,2][i%4],i*PPQ,410,i%2?78:93));
      bass.clips.push(c);
    }
    if(bar===0||bar===4) {
      const d=clip(bar?'Ride groove':'Closed hats',start,PPQ*16);
      for(let i=0;i<32;i++) {const t=i*240;d.notes.push(note(bar?51:42,t,90,i%2?53:69));
        if(i%4===0||i%4===2)d.notes.push(note(i%4===0?36:38,t,120,i%4===0?100:87));}
      kit.clips.push(d);
    }
    if(bar===2||bar===6) {
      const melody=clip('Answer',start,PPQ*6);
      [72,76,79,74,71,67].forEach((p,i)=>melody.notes.push(note(p,i*PPQ,320,i%2?76:90)));
      lead.clips.push(melody);
    }
  }
  s.tracks.push(bass,kit,lead);return validate(s);
}
