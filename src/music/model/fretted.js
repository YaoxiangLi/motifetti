import {guitarTuning, fretFor} from './instruments.js';
import {midiPitch, makePart, editableScore, makeMeasure, validateScore} from './score.js';

export const tuningPresets = {
  standard: {label:'Guitar · standard',pitches:guitarTuning},
  dropD: {label:'Guitar · drop D',pitches:[64,59,55,50,45,38]},
  dadgad: {label:'Guitar · DADGAD',pitches:[62,57,55,50,45,38]},
  guitar7: {label:'7-string guitar',pitches:[64,59,55,50,45,40,35]},
  guitar8: {label:'8-string guitar',pitches:[64,59,55,50,45,40,35,30]},
  bass4: {label:'4-string bass',pitches:[43,38,33,28]},
  bass5: {label:'5-string bass',pitches:[43,38,33,28,23]},
  bass6: {label:'6-string bass',pitches:[48,43,38,33,28,23]}
};

const spellings=[['C',0],['C',1],['D',0],['E',-1],['E',0],['F',0],['F',1],['G',0],['A',-1],['A',0],['B',-1],['B',0]];
export const stringsOf = part => part.tuning ?? guitarTuning;

export function frettedPitch(part, string, fret) {
  const open=stringsOf(part)[string-1];
  if(!Number.isInteger(string)||open==null||!Number.isInteger(fret)||fret<0||fret>24) {
    throw new Error('Choose an available string and a fret from 0 to 24.');
  }
  const midi=open+fret+(part.capo ?? 0);
  if(midi<12||midi>127) throw new Error('The resulting pitch is outside the supported notation range.');
  const [step,alter]=spellings[midi%12];
  return {step,alter,octave:Math.floor(midi/12)-1,string,fret};
}

export function makeFrettedPart(preset='standard') {
  const {label,pitches}=tuningPresets[preset];
  return {...makePart(label,preset.startsWith('bass')?'bass':'treble8vb'), fretted:true,tuning:[...pitches],capo:0};
}

// Reassign missing positions while leaving explicit fingerings and score pitches intact.
export function assignFingerings(event, part) {
  const tuning=stringsOf(part);
  const used=new Set(event.pitches.map(head=>head.string).filter(Boolean));
  const open=event.pitches.filter(head=>!head.string).map(head=>({
    head,
    choices:tuning.flatMap((midi,i)=>{
      const fret=midiPitch(head)-midi-(part.capo ?? 0);
      return fret>=0&&fret<=24&&!used.has(i+1)?[{string:i+1,fret}]:[];
    }).sort((a,b)=>a.fret-b.fret)
  })).sort((a,b)=>a.choices.length-b.choices.length);
  const matched=new Map();
  function assign(entry, seen) {
    for(const choice of entry.choices) {
      if(seen.has(choice.string)) continue;
      seen.add(choice.string);
      const previous=matched.get(choice.string);
      if(previous && !assign(previous.entry,seen)) continue;
      matched.set(choice.string,{entry,choice});
      return true;
    }
    return false;
  }
  if(!open.every(entry=>assign(entry,new Set()))) {
    throw new Error('This chord cannot be placed on separate playable strings in the current tuning.');
  }
  for(const {entry,choice} of matched.values()) Object.assign(entry.head,choice);
}

export function retunePart(score, part, tuning, capo, keepFrets) {
  if(!Array.isArray(tuning)||tuning.length<4||tuning.length>12||
    tuning.some(pitch=>!Number.isInteger(pitch)||pitch<12||pitch>127)||!Number.isInteger(capo)||capo<0||capo>12) {
    throw new Error('Enter 4–12 open pitches from MIDI 12 to 127 and a capo from 0 to 12.');
  }
  const edits=[];
  const tuned={...part,tuning,capo};
  for(const measure of score.measures) for(const entry of measure.events) {
    if(entry.partId!==part.id) continue;
    for(const head of entry.pitches) if(head.string) {
      const patch=keepFrets?frettedPitch(tuned,head.string,head.fret):
        {fret:fretFor(midiPitch(head),head.string,tuning,capo)};
      edits.push([head,patch]);
    }
  }
  Object.assign(part,{tuning:[...tuning],capo});
  for(const [head,patch] of edits) Object.assign(head,patch);
}

export function newTabScore(title='Untitled tab') {
  const score=editableScore(title);
  score.parts=[makeFrettedPart()];
  return score;
}

export function demoTabScore() {
  const score=newTabScore('Open strings');
  score.bpm=100;
  const part=score.parts[0];
  part.guitarSound='nylon';
  const add=(measure,value,positions)=>measure.events.push({
    id:crypto.randomUUID(),partId:part.id,voice:1,value,dots:0,velocity:90,
    pitches:positions.map(([string,fret])=>({...frettedPitch(part,string,fret),id:crypto.randomUUID()}))
  });
  for(const position of [[6,0],[5,2],[4,2],[3,0]]) add(score.measures[0],4,[position]);
  const second=makeMeasure();
  add(second,2,[[6,0],[5,2],[4,2],[3,0],[2,0],[1,0]]);
  add(second,4,[]);
  add(second,4,[[1,3]]);
  score.measures.push(second);
  return validateScore(score);
}

// Original eight-bar fingerstyle study. Positions are ordered from bass to melody.
export function fingerstyleStudy() {
  const score=demoTabScore();
  const part=score.parts[0];
  const chords=[
    [[5,3],[4,2],[3,0],[2,1],[1,0]],
    [[6,3],[4,0],[3,0],[2,0],[1,3]],
    [[5,0],[4,2],[3,2],[2,1],[1,0]],
    [[4,0],[3,2],[2,3],[1,2],[1,3]],
    [[5,2],[4,0],[3,2],[2,0],[1,2]],
    [[6,0],[5,2],[4,2],[3,0],[1,0]]
  ];
  for(const [index,shape] of chords.entries()) {
    const bar=makeMeasure();
    for(const [beat,tone] of [0,1,2,3,4,3,2,1].entries()) {
      const [string,fret]=shape[tone];
      bar.events.push({id:crypto.randomUUID(),partId:part.id,voice:1,value:8,dots:0,
        velocity:[88,65,71,68,82,66,72,63][beat],
        pitches:[{...frettedPitch(part,string,fret),id:crypto.randomUUID(),techniques:{letRing:true}}]});
    }
    if(index===chords.length-1) {
      bar.events.splice(4,4,{...bar.events[4],value:2,pitches:shape.map(([string,fret])=>({
        ...frettedPitch(part,string,fret),id:crypto.randomUUID()
      }))});
    }
    score.measures.push(bar);
  }
  return validateScore(score);
}
