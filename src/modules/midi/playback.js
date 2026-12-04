import {clock} from './model.js';

export function compileSequence(song, first, last, useMIDI) {
  const time=clock(song.tempos);
  const notes=[], midi=[];
  const solo=song.tracks.some(part=>part.solo);
  for(const part of song.tracks) {
    if(part.mute||(solo&&!part.solo)) continue;
    const events=[...part.controls].sort((a,b)=>a.tick-b.tick);
    const channel=part.channel;
    if(useMIDI) {
      const states=new Map([['programChange',{type:'programChange',programNumber:part.program}]]);
      const bytes=event=>{
        if(event.type==='programChange') return [0xc0+channel,event.programNumber];
        if(event.type==='controller') return [0xb0+channel,event.controllerType,event.value];
        return [0xe0+channel,(event.value+8192)&127,(event.value+8192)>>7];
      };
      const eventKey=e=>e.type==='controller'?e.type+e.controllerType:e.type;
      for(const event of events) {
        if(event.tick<=first) states.set(eventKey(event),event);
        else if(event.tick<last) midi.push({at:time.secondsAt(event.tick),order:1,bytes:bytes(event)});
      }
      for(const event of states.values()) midi.push({at:time.secondsAt(first),order:1,bytes:bytes(event)});
    }
    for(const clip of part.clips) for(const note of clip.notes) {
      const start=clip.start+note.start, end=start+note.length;
      if(start>=last||end<=first) continue;
      if(useMIDI) {
        midi.push({at:time.secondsAt(Math.max(first,start)),order:2,bytes:[0x90+channel,note.pitch,note.velocity]});
        midi.push({at:time.secondsAt(Math.min(last,end)),order:0,bytes:[0x80+channel,note.pitch,0]});
      } else {
        const instrument=events.findLast(e=>e.tick<=start&&e.type==='programChange')?.programNumber??part.program;
        notes.push({at:time.secondsAt(start),end:time.secondsAt(end),midi:note.pitch,
          gain:part.gain*note.velocity/127,pan:part.pan,program:instrument,
          pluck:instrument>=24&&instrument<=39,sound:instrument>=32?'bass':instrument>=29?'drive':instrument>=26?'clean':'acoustic',
          drum:channel===9?note.pitch:undefined});
      }
    }
  }
  return {notes:notes.sort((a,b)=>a.at-b.at),midi:midi.sort((a,b)=>a.at-b.at||a.order-b.order),clicks:[]};
}

export function midiBytes(data) {
  const [status,number,value]=data;
  const channel=status&15;
  switch(status&0xf0) {
    case 0x80: return {channel,type:'off',pitch:number};
    case 0x90: return value?{channel,type:'on',pitch:number,velocity:value}:{channel,type:'off',pitch:number};
    case 0xb0: return {channel,type:'controller',controllerType:number,value};
    case 0xc0: return {channel,type:'programChange',programNumber:number};
    case 0xe0: return {channel,type:'pitchBend',value:number+(value<<7)-8192};
    default: return null;
  }
}
