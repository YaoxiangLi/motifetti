import midiFile from './vendor/midi-file.js';
import {editableScore, makeMeasure, makePart, validateScore, eventDuration, measureSpan, timeNumber, midiPitch} from '../music/model/score.js';
import {id, midiToWritten, writtenShape, fillRest} from './timing.js';

const signature=[77,84,104,100];
const divisions=480;
const grid=16;
const whole=grid*4;
const boundedMidi=value=>Math.max(0,Math.min(127,value));

function sequential(events) {
  events.sort((a,b)=>a.tick-b.tick || (a.type==='noteOff'?-1:b.type==='noteOff'?1:0));
  let previous=0;
  const track=events.map(({tick,...event})=>{
    const deltaTime=tick-previous;
    previous=tick;
    return {...event,deltaTime};
  });
  track.push({deltaTime:0,type:'endOfTrack'});
  return track;
}

export function writeSMF(score, format=1) {
  validateScore(score);
  const tracks=[];
  const conductor=[{type:'trackName',text:score.metadata.title,tick:0}];
  let tick=0, previousTempo=0;
  const starts=[];
  for(const [i,measure] of score.measures.entries()) {
    starts.push(tick);
    const bpm=measure.tempo ?? (!i?score.bpm:previousTempo);
    if(bpm!==previousTempo) conductor.push({type:'setTempo',microsecondsPerBeat:Math.round(60000000/bpm),tick});
    previousTempo=bpm;
    conductor.push({type:'timeSignature',numerator:measure.beats,denominator:measure.unit,metronome:24,thirtyseconds:8,tick});
    if(!i||measure.key!=null) conductor.push({type:'keySignature',key:measure.key ?? score.key,scale:0,tick});
    tick+=Math.round(timeNumber(measureSpan(measure))*divisions*4);
  }
  const channels=Array.from({length:16},(_,i)=>i).filter(i=>i!==9);
  for(const [i,part] of score.parts.entries()) {
    const channel=part.clef==='percussion'?9:(part.midiChannel ?? channels[i%15]);
    const events=[{type:'trackName',text:part.name,tick:0}];
    const controlEvents=part.midiEvents ?? [];
    if (!controlEvents.some(event=>event.type==='programChange')) {
      events.push({type:'programChange',channel,programNumber:part.program ?? 0,tick:0});
    }
    for(const {tick:gridTick,...event} of controlEvents) events.push({...event,channel,tick:Math.round(gridTick*divisions/grid)});
    const continuation=new Map();
    for(const [j,measure] of score.measures.entries()) {
      const positions=new Map();
      for(const event of measure.events.filter(item=>item.partId===part.id)) {
        const from=positions.get(event.voice) ?? starts[j];
        const length=Math.round(timeNumber(eventDuration(event))*divisions*4);
        const to=from+length;
        const delay=Math.round((event.offsetMs ?? 0) * (measure.tempo ?? score.bpm)*divisions/60000);
        positions.set(event.voice,to);
        for(const pitch of event.pitches) {
          const noteNumber=boundedMidi(pitch.drum ?? event.drum ?? midiPitch(pitch)+part.transpose);
          const start=continuation.get(pitch.id);
          const attack=Math.max(0,from+(start||pitch.tie?0:delay));
          if(!start) events.push({type:'noteOn',channel,noteNumber,tick:attack,velocity:event.velocity});
          if(pitch.tie) continuation.set(pitch.tie,start ?? {from});
          else events.push({type:'noteOff',channel,noteNumber,tick:Math.max(start?to:attack+Math.round(length*(event.gate ?? 100)/100),attack+1),velocity:0});
        }
      }
    }
    tracks.push(events);
  }
  const output=format===0?[sequential(conductor.concat(...tracks))]:[sequential(conductor),...tracks.map(sequential)];
  return new Uint8Array(midiFile.writeMidi({header:{format,ticksPerBeat:divisions},tracks:output}));
}

export function readSMF(bytes) {
  if(!signature.every((byte,i)=>bytes[i]===byte)) throw new Error('Invalid Standard MIDI File header.');
  let parsed;
  try { parsed=midiFile.parseMidi(bytes); } catch { throw new Error('The MIDI file contains an invalid event or chunk.'); }
  const {header,tracks}=parsed;
  if(header.numTracks!==tracks.length) throw new Error('The MIDI file is missing tracks.');
  if(![0,1].includes(header.format)||!header.ticksPerBeat) throw new Error('This importer supports MIDI formats 0 and 1 with ticks-per-beat timing.');
  const quantize=tick=>Math.round(tick*grid/header.ticksPerBeat);
  const score=editableScore('Imported MIDI');
  score.parts=[]; score.measures=[];
  const metas=new Map();
  let last=1;
  const sourceEvents=[];
  for(const [index,track] of tracks.entries()) {
    const lanes=new Map();
    let tick=0, name='Track '+(index+1);
    for(const event of track) {
      tick+=event.deltaTime;
      const at=quantize(tick);
      if(event.type==='trackName') {
        name=event.text;
        if(index===0 && event.text) score.metadata.title=event.text;
      }
      if(['setTempo','timeSignature','keySignature'].includes(event.type)) {
        const atTick=metas.get(at) ?? {};
        atTick[event.type]=event;
        metas.set(at,atTick);
      }
      if(event.channel==null) continue;
      if(!lanes.has(event.channel)) lanes.set(event.channel,{active:new Map(),notes:[],controls:[]});
      const lane=lanes.get(event.channel);
      if(event.type==='noteOn' && event.velocity) {
        const open=lane.active.get(event.noteNumber) ?? [];
        open.push({at,velocity:event.velocity,note:event.noteNumber});
        lane.active.set(event.noteNumber,open);
      } else if(event.type==='noteOff'||event.type==='noteOn') {
        const open=lane.active.get(event.noteNumber)?.shift();
        if(open) {
          lane.notes.push({...open,end:Math.max(at,open.at+1)});
          last=Math.max(last,at,open.at+1);
        }
      } else if(['controller','programChange','pitchBend','channelAftertouch','noteAftertouch'].includes(event.type)) {
        const {deltaTime,...data}=event;
        lane.controls.push({...data,tick:at});
        last=Math.max(last,at+1);
      } else sourceEvents.push({index,tick,event});
    }
    for(const [channel,lane] of lanes) {
      if(!lane.notes.length && !lane.controls.length) continue;
      const part=makePart(lanes.size>1?name+' · '+(channel+1):name,channel===9?'percussion':'treble');
      part.midiChannel=channel;
      part.midiEvents=lane.controls;
      part.midiNotes=lane.notes;
      score.parts.push(part);
    }
  }
  let cursor=0, beats=4, unit=4, tempo=120;
  const spans=[];
  const boundaries=[...metas.keys()].sort((a,b)=>a-b);
  while(cursor<last) {
    if(score.measures.length>=8192) throw new Error('The MIDI timeline exceeds the supported measure count.');
    const events=metas.get(cursor);
    if(events?.timeSignature) ({numerator:beats,denominator:unit}=events.timeSignature);
    if(!Number.isInteger(beats)||beats<=0||beats>32||unit>64) throw new Error('Unsupported MIDI time signature.');
    const measure=makeMeasure(beats,unit);
    if(events?.setTempo) {
      tempo=Math.min(300,Math.max(20,Math.round(60000000/events.setTempo.microsecondsPerBeat)));
      measure.tempo=tempo;
    }
    if(events?.keySignature) measure.key=events.keySignature.key;
    const nominal=beats*whole/unit;
    const boundary=boundaries.find(value=>value>cursor&&value<cursor+nominal);
    const size=boundary==null?nominal:boundary-cursor;
    if(size<nominal) measure.pickup={numerator:size,denominator:whole};
    score.measures.push(measure); spans.push({cursor,end:cursor+size,measure});
    cursor+=size;
  }
  score.bpm=score.measures[0]?.tempo ?? 120;
  if(!score.parts.length) score.parts.push(makePart());
  for(const part of score.parts) {
    const voices=[];
    const notes=part.midiNotes ?? [];
    delete part.midiNotes;
    for(const note of notes.sort((a,b)=>a.at-b.at||a.note-b.note)) {
      let lane=voices.find(entries=>entries.at(-1).at===note.at && entries.at(-1).end===note.end);
      if(lane) {
        lane.at(-1).notes.push(note);
        continue;
      }
      lane=voices.find(entries=>entries.at(-1).end<=note.at);
      if(!lane) {lane=[];voices.push(lane);}
      if(voices.length>8) throw new Error('MIDI overlap exceeds eight editable voices on a channel.');
      lane.push({at:note.at,end:note.end,notes:[note]});
    }
    for(const [i,voice] of voices.entries()) {
      let spanIndex=0, used=0, previousHeads=[];
      for(const entry of voice) {
        let at=entry.at;
        previousHeads=[];
        while(at<entry.end) {
          while(spans[spanIndex].end<=at) {spanIndex++;used=0;}
          const span=spans[spanIndex];
          const limit=Math.min(entry.end,span.end);
          fillRest(span.measure,part.id,i+1,at-span.cursor-used,whole);
          let length=limit-at;
          let shape;
          while(!(shape=writtenShape(length,whole))) length--;
          const pitches=entry.notes.map(note=>midiToWritten(note.note));
          pitches.forEach((pitch,j)=>{if(previousHeads[j]) previousHeads[j].tie=pitch.id;});
          const drum=part.clef==='percussion'?[36,38,42,46,49].find(note=>note===entry.notes[0].note) ?? null:null;
          span.measure.events.push({...shape,id:id(),partId:part.id,voice:i+1,pitches,drum,velocity:entry.notes[0].velocity});
          previousHeads=pitches;
          used=at+length-span.cursor;
          at+=length;
        }
      }
    }
  }
  score.sourceExtensions={format:'midi',original:Array.from(bytes),unmapped:sourceEvents,warnings:[
    'MIDI was quantized to a 64th-note grid. Enharmonic spelling, rests, voice assignments and engraving were inferred.',
    'Original MIDI bytes remain attached to the native Motifetti project.'
  ]};
  return validateScore(score);
}

export const smf={
  id:'smf',extension:'.mid',
  async probe(file) {
    const prefix=new Uint8Array(await file.slice(0,4).arrayBuffer());
    return signature.every((byte,i)=>byte===prefix[i]);
  },
  async import(file) {return readSMF(new Uint8Array(await file.arrayBuffer()));},
  export(score) {return new Blob([writeSMF(score,1)],{type:'audio/midi'});}
};

export const smf0={
  id:'smf0',extension:'.mid',
  export(score) {return new Blob([writeSMF(score,0)],{type:'audio/midi'});}
};
