import midiFile from './vendor/midi-file.js';
import {PPQ, project, track, clip, note, validate, ticksLength} from '../modules/midi/model.js';

const eventTypes=new Set(['controller','pitchBend','programChange']);
const signature=[77,84,104,100];

export function readSequence(bytes) {
  if(bytes.length<14||!signature.every((byte,index)=>bytes[index]===byte)) throw new Error('Choose a Standard MIDI File.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const length=view.getUint32(4);
  if(length<6||length>bytes.length-8) throw new Error('Invalid MIDI header length.');
  for(let begin=8+length;begin<bytes.length;) {
    if(begin+8>bytes.length || view.getUint32(begin)!==0x4d54726b) throw new Error('Invalid MIDI track header.');
    const end=begin+8+view.getUint32(begin+4);
    if(end>bytes.length) throw new Error('A MIDI track ends before its declared length.');
    begin=end;
  }
  let parsed;
  try {parsed=midiFile.parseMidi(bytes);} catch {throw new Error('The MIDI file contains a malformed event.');}
  const {header,tracks}=parsed;
  if(![0,1].includes(header.format)||!header.ticksPerBeat||header.numTracks!==tracks.length) {
    throw new Error('Use a MIDI format 0 or 1 file with ticks-per-quarter timing.');
  }
  const song=project();
  song.title='Imported sequence';
  song.tracks=[];
  const extras=[];
  const tempos=new Map(song.tempos.map(e=>[e.tick,e]));
  const meters=new Map(song.meters.map(e=>[e.tick,e]));
  for(const [index,source] of tracks.entries()) {
    const lanes=new Map();
    let position=0,name='Track '+(index+1);
    for(const event of source) {
      position+=event.deltaTime;
      if(!Number.isSafeInteger(position)||event.deltaTime<0) throw new Error('Invalid MIDI delta time.');
      const tick=Math.round(position*PPQ/header.ticksPerBeat);
      if(event.type==='trackName') {
        name=event.text;
        if(index===0 && event.text) song.title=event.text;
      }
      if(event.type==='setTempo') tempos.set(tick,{tick,microseconds:event.microsecondsPerBeat});
      if(event.type==='timeSignature') meters.set(tick,{tick,beats:event.numerator,unit:event.denominator});
      if(event.meta||event.channel==null) {
        if(!['trackName','setTempo','timeSignature','endOfTrack'].includes(event.type)) {
          const {deltaTime,...data}=event;
          extras.push({track:index,tick,...data,data:data.data ? Array.from(data.data) : undefined});
        }
        continue;
      }
      if(!lanes.has(event.channel)) lanes.set(event.channel,{part:track(name,event.channel),held:new Map(),notes:[]});
      const lane=lanes.get(event.channel);
      const queue=lane.held.get(event.noteNumber) ?? [];
      if(event.type==='noteOn' && event.velocity) {
        queue.push({tick,velocity:event.velocity});
        lane.held.set(event.noteNumber,queue);
      } else if(event.type==='noteOff'||event.type==='noteOn') {
        const prev=queue.shift();
        if(prev) lane.notes.push(note(event.noteNumber,prev.tick,Math.max(1,tick-prev.tick),prev.velocity));
      } else if(eventTypes.has(event.type)) {
        const {deltaTime,channel,...data}=event;
        lane.part.controls.push({...data,tick});
      } else {
        const {deltaTime,...data}=event;
        extras.push({track:index,tick,...data});
      }
    }
    const end=Math.round(position*PPQ/header.ticksPerBeat);
    for(const [channel,{part,held,notes}] of lanes) {
      for(const [pitch,pending] of held) for(const n of pending) notes.push(note(pitch,n.tick,Math.max(1,end-n.tick),n.velocity));
      if(!notes.length&&!part.controls.length) continue;
      part.name=lanes.size>1?`${name} · Ch ${channel+1}`:name;
      const start=notes.reduce((min,n)=>Math.min(min,n.start),Infinity);
      if(Number.isFinite(start)) {
        const length=notes.reduce((max,n)=>Math.max(max,n.start+n.length-start),1);
        part.clips.push({...clip(name,start,length),notes:notes.map(n=>({...n,start:n.start-start}))});
      }
      song.tracks.push(part);
    }
  }
  song.tempos=[...tempos.values()].sort((a,b)=>a.tick-b.tick);
  song.meters=[...meters.values()].sort((a,b)=>a.tick-b.tick);
  if(!song.tracks.length) song.tracks.push({...track(),clips:[clip()]});
  song.importedResolution=header.ticksPerBeat;
  if(extras.length) song.sourceEvents=extras;
  return validate(song);
}

function deltas(events,end) {
  let previous=0;
  const priority=event=>event.type==='noteOff'?0:event.type==='noteOn'?2:1;
  const output=events.sort((a,b)=>a.tick-b.tick||priority(a)-priority(b)).map(({tick,...event})=>{
    const deltaTime=tick-previous;
    previous=tick;
    return {...event,deltaTime};
  });
  output.push({type:'endOfTrack',deltaTime:Math.max(0,end-previous)});
  return output;
}

export function writeSequence(song,format=1) {
  validate(song);
  if(format!==0&&format!==1) throw new Error('Select MIDI format 0 or 1.');
  const end=ticksLength(song);
  const conductor=[{tick:0,type:'trackName',text:song.title},
    ...song.tempos.map(({tick,microseconds})=>({tick,type:'setTempo',microsecondsPerBeat:microseconds})),
    ...song.meters.map(({tick,beats,unit})=>({tick,type:'timeSignature',numerator:beats,denominator:unit,metronome:24,thirtyseconds:8}))];
  const tracks=song.tracks.map(part=>{
    const channel=part.channel;
    const events=[{tick:0,type:'trackName',text:part.name}];
    if(!part.controls.some(event=>event.type==='programChange'&&event.tick===0)) {
      events.push({tick:0,type:'programChange',channel,programNumber:part.program});
    }
    events.push(...part.controls.map(event=>({...event,channel})));
    for(const item of part.clips) for(const n of item.notes) {
      const tick=item.start+n.start;
      events.push({tick,type:'noteOn',channel,noteNumber:n.pitch,velocity:n.velocity});
      events.push({tick:tick+n.length,type:'noteOff',channel,noteNumber:n.pitch,velocity:0});
    }
    return events;
  });
  return new Uint8Array(midiFile.writeMidi({
    header:{format,ticksPerBeat:PPQ},
    tracks:format===0?[deltas(conductor.concat(...tracks),end)]:[deltas(conductor,end),...tracks.map(events=>deltas(events,end))]
  }));
}
