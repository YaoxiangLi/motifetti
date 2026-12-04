import {clock} from './model.js';

export function compileSequence(song, first, last, useMIDI) {
  const time=clock(song.tempos);
  const notes=[], midi=[];
  const solo=song.tracks.some(part=>part.solo)||song.audioRegions?.some(region=>region.solo);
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
      if(events.some(e=>e.type==='controller'&&e.controllerType===64)) {
        states.set('controller64',{type:'controller',controllerType:64,value:0});
      }
      if(events.some(e=>e.type==='pitchBend')) states.set('pitchBend',{type:'pitchBend',value:0});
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
          velocity:note.velocity,gain:part.gain*note.velocity/127,pan:part.pan,program:instrument,
          pluck:instrument>=24&&instrument<=39,sound:instrument>=32?'bass':instrument>=29?'drive':instrument>=26?'clean':'acoustic',
          drum:channel===9?note.pitch:undefined});
      }
    }
  }
  return {instrumentBank:true,notes:notes.sort((a,b)=>a.at-b.at),midi:midi.sort((a,b)=>a.at-b.at||a.order-b.order),clicks:[]};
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

export class MIDITransport {
  running=false;
  #start=0;
  #end=0;
  #origin=0;
  #loop=false;
  #heldPosition=0;
  #timer;
  #output;
  #channels;

  get position() {
    if(!this.running) return this.#heldPosition;
    const elapsed=Math.max(0,(performance.now()-this.#origin)/1000);
    return this.#loop ? this.#start+elapsed%(this.#end-this.#start) : Math.min(this.#end,this.#start+elapsed);
  }

  play(timeline,first,end,loop,update,output) {
    this.stop();
    if(loop&&end-first<.025) throw new Error('Choose a loop of at least 25 milliseconds.');
    this.#start=first;
    this.#end=end;
    this.#loop=loop;
    this.#origin=performance.now()+45;
    this.#output=output;
    this.#channels=new Set(timeline.midi.map(event=>event.bytes[0]&15));
    this.running=true;
    const duration=(end-first)*1000;
    let cycle=0, index=0;
    const tick=()=>{
      const now=performance.now();
      if(!loop&&now>=this.#origin+duration) {
        this.stop();
        update(end,false);
        return;
      }
      if(loop) {
        const active=Math.max(0,Math.floor((now-this.#origin)/duration));
        if(active>cycle) {cycle=active;index=0;}
      }
      try {
        while(index<timeline.midi.length) {
          const event=timeline.midi[index];
          const at=this.#origin+cycle*duration+(event.at-first)*1000;
          if(at>now+90) break;
          output.send(event.bytes,Math.max(at,now));
          if(++index===timeline.midi.length) {
            if(!loop) break;
            index=0;
            cycle++;
          }
        }
      } catch(error) {
        const position=this.position;
        this.stop();
        update(position,false,error);
        return;
      }
      update(this.position,true);
      this.#timer=setTimeout(tick,20);
    };
    tick();
  }

  stop() {
    this.#heldPosition=this.position;
    this.running=false;
    clearTimeout(this.#timer);
    if(!this.#output) return;
    try {
      this.#output.clear();
      for(const channel of this.#channels) {
        this.#output.send([0xb0+channel,64,0]);
        this.#output.send([0xb0+channel,123,0]);
        this.#output.send([0xb0+channel,120,0]);
      }
    } catch { /* A disconnected output cannot accept cleanup messages. */ }
    this.#output=undefined;
  }
}
