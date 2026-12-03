import {clefs} from '../music/model/clefs.js';
import {editableScore, makeMeasure, makePart, eventDuration, timeNumber, validateScore, midiPitch, pitchAt} from '../music/model/score.js';
import {xmlChild as child, xmlChildren as children, parseXML, midiToWritten, fillRest, id} from './timing.js';

// The octave-clef codes were compared with the producer's rendered clef fixture.
const overtureClefs = {0:'treble',1:'bass',7:'treble8va',8:'bass8va',9:'treble8vb',10:'bass8vb',11:'percussion',12:'percussion'};
const maximumSize=32*1024*1024;

async function inflate(file) {
  const input=file.stream().pipeThrough(new DecompressionStream('deflate'));
  const reader=input.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const parts=[];
  let total=0;
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      total+=value.length;
      if(total>maximumSize) throw new Error('Overture score expands beyond the supported size.');
      parts.push(decoder.decode(value,{stream:true}));
    }
    parts.push(decoder.decode());
    return parts.join('');
  } finally { await reader.cancel(); }
}

const attr=(element,name,fallback)=>element?.hasAttribute(name)?Number(element.getAttribute(name)):fallback;

export function readOVEX(source) {
  const root=parseXML(source);
  const publishedVersion=root.getAttribute('version');
  if(root.localName!=='Score'||!/^5\.\d+$/.test(publishedVersion ?? '')||!child(root,'TrackData')) {
    throw new Error('This file does not match the verified Overture 5 score structure.');
  }
  const fields=child(root,'Titles');
  const title=child(fields,'Title')?.getAttribute('line-1') ??
    root.querySelector('Title')?.getAttribute('line-1') ?? 'Imported Overture score';
  const score=editableScore(title);
  const inputMeasures=children(child(root,'Measures'),'Measure');
  const inputTracks=children(child(root,'Tracks'),'Track');
  const trackData=children(child(root,'TrackData'),'Track');
  if(!inputMeasures.length||!inputTracks.length) throw new Error('Overture score does not contain measures and tracks.');
  const notices=new Set(['This OVEX import covers verified notes, chords, rests, meters and tempo. Original Overture details remain attached to the native Motifetti score.']);
  score.measures=inputMeasures.map(element=>{
    const meter=child(element,'Meter'), settings=child(element,'Settings');
    const measure=makeMeasure(attr(meter,'topNum',4),attr(meter,'botNum',4));
    const tempo=Math.round(attr(settings,'tempo',9600)/100);
    if(tempo>=20&&tempo<=300) measure.tempo=tempo;
    return measure;
  });
  score.parts=[];
  score.bpm=score.measures[0].tempo ?? 96;
  for(const track of inputTracks) {
    const number=attr(track,'number',score.parts.length);
    const part=makePart(track.getAttribute('name') || 'Track '+(number+1));
    const staff=child(track,'Staff');
    let currentClef=overtureClefs[attr(staff,'clef',0)];
    if (!currentClef) {
      currentClef='treble';
      notices.add('Unsupported Overture clefs are displayed in treble while MIDI pitch is preserved.');
    }
    part.clef=currentClef;
    if(attr(staff,'key',0)!==0) notices.add('An Overture key signature could not be mapped reliably.');
    score.parts.push(part);
    const music=trackData.find(element=>attr(element,'number',-1)===number);
    for(const bar of children(music,'TrkBar')) {
      const index=attr(bar,'number',-1);
      const measure=score.measures[index];
      if(!measure) throw new Error('Overture track references a missing measure.');
      const meter=child(inputMeasures[index],'Meter');
      const clocks=attr(meter,'barClocks',measure.beats*480*4/measure.unit);
      const whole=clocks*measure.unit/measure.beats;
      if(!Number.isSafeInteger(whole)||whole<=0) throw new Error('Invalid Overture clock resolution.');
      const voices=new Map();
      const items=child(bar,'Items');
      const clefChanges=children(items,'Clef');
      const opening=clefChanges.find(change=>attr(change,'clock',0)===0);
      if (opening) currentClef=overtureClefs[attr(opening,'index',-1)] ?? 'treble';
      if (currentClef!==part.clef || index>0) {
        measure.clefs ??= {};
        measure.clefs[part.id]=currentClef;
      }
      for(const note of Array.from(items?.children ?? [])) {
        if(note.localName==='Clef') continue;
        if(!['Note','Rest'].includes(note.localName)) {
          notices.add('Additional Overture markings are stored in the original XML.');
          continue;
        }
        // Whole through sixteenth indices were compared with corresponding exported XML.
        const value={1:1,2:2,3:4,4:8,5:16}[attr(note,'index',-1)];
        if(!value) throw new Error('This OVEX contains an unverified duration. Export MusicXML from Overture to open it here.');
        const voice=1+attr(note,'voice',0);
        const onset=attr(note,'clock',0);
        const heads=children(child(note,'Parts'),'Head');
        if(note.localName==='Note'&&!heads.length) throw new Error('An Overture note has no supported noteheads.');
        const pitches=heads.map(head=>{
          const midi=attr(head,'pitch',-1);
          if(!Number.isInteger(midi)||midi<12||midi>127) throw new Error('Invalid Overture pitch.');
          const pitch=midiToWritten(midi);
          const position=pitchAt(clefs[currentClef].bottom+4+attr(head,'sPos',0));
          const alter=midi-midiPitch(position);
          if(Math.abs(alter)<=2) Object.assign(pitch,position,{alter});
          return pitch;
        });
        const entry={id:id(),partId:part.id,voice,value,dots:attr(note,'numDots',0),pitches,velocity:attr(heads[0],'onVelocity',90),onset};
        const lane=voices.get(voice) ?? [];
        lane.push(entry);
        voices.set(voice,lane);
      }
      const outgoing=clefChanges.filter(change=>attr(change,'clock',0)>0).at(-1);
      if(outgoing) {
        const selected=overtureClefs[attr(outgoing,'index',-1)];
        if(!selected) notices.add('Unsupported Overture clefs are displayed in treble while MIDI pitch is preserved.');
        if(attr(outgoing,'clock',0)<clocks-1) notices.add('A mid-measure Overture clef change was moved to the next bar.');
        currentClef=selected ?? 'treble';
      }
      for(const [voice,entries] of voices) {
        let cursor=0;
        for(const {onset,...entry} of entries.sort((a,b)=>a.onset-b.onset)) {
          if(onset<cursor) throw new Error('Overlapping Overture notes need MusicXML conversion.');
          fillRest(measure,part.id,voice,onset-cursor,whole);
          measure.events.push(entry);
          cursor=onset+timeNumber(eventDuration(entry))*whole;
        }
      }
    }
  }
  score.sourceExtensions={format:'ovex',version:publishedVersion,original:source,warnings:[...notices]};
  return validateScore(score);
}

export const ovex={
  id:'ovex',
  async probe(file) {
    if(/\.ovex\.xml$/i.test(file.name)) return /<Score\s[^>]*version="5\.[0-9]+"/.test(await file.slice(0,4096).text());
    if(!/\.ovex$/i.test(file.name)) return false;
    const prefix=new Uint8Array(await file.slice(0,2).arrayBuffer());
    return prefix[0]===120 && ((prefix[0]<<8)+prefix[1])%31===0;
  },
  async import(file) {return readOVEX(await (/\.xml$/i.test(file.name)?file.text():inflate(file)));}
};
