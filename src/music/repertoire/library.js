import {newTabScore, makeFrettedPart, frettedPitch} from '../model/fretted.js';
import {makeMeasure, validateScore} from '../model/score.js';

// Pitches in the tune rows are MIDI notes. Each pair gives pitch and quarter-note beats.
const twinkleA = [[[60,1],[60,1],[67,1],[67,1]], [[69,1],[69,1],[67,2]],
  [[65,1],[65,1],[64,1],[64,1]], [[62,1],[62,1],[60,2]]];
const twinkleB = [[[67,1],[67,1],[65,1],[65,1]], [[64,1],[64,1],[62,2]]];
const brotherA = [[60,1],[62,1],[64,1],[60,1]], brotherB = [[64,1],[65,1],[67,2]];
const bells = [[67,.5],[69,.5],[67,.5],[65,.5],[64,1],[60,1]], ending = [[60,1],[55,1],[60,2]];
const pieces = [
  {id:'mountains',title:'I Love the Mountains',detail:'Sing-along backing',bpm:104,
    harmony:[['C','G7'],...Array.from({length:8},()=>[['C','Am'],['Dm','G7']]).flat(),['C','C']],
    sections:{0:'Intro · 4 beats',1:'Sing',9:'Sing again',17:'Ending'}},
  {id:'twinkle',title:'Twinkle, Twinkle, Little Star',detail:'Melody and accompaniment',bpm:92,
    melody:[...twinkleA,...twinkleB,...twinkleB,...twinkleA],
    harmony:[['C','C'],['F','C'],['F','C'],['G7','C'],['C','F'],['C','G7'],['C','F'],['C','G7'],
      ['C','C'],['F','C'],['F','C'],['G7','C']]},
  {id:'brother',title:'Frère Jacques',detail:'Melody and accompaniment',bpm:100,
    melody:[brotherA,brotherA,brotherB,brotherB,bells,bells,ending,ending],
    harmony:Array.from({length:8},()=>['C','C'])}
];

export const repertoire = pieces.map(({id,title,detail,bpm})=>({id,title,detail,bpm}));

// Bass string and upper voices in open position, low to high.
const voicings = {C:[48,55,60,64], Am:[45,57,60,64], Dm:[50,57,62,65],
  G7:[43,55,59,65], F:[53,57,60,65]};

function event(part, pitches, beats, velocity, chordSymbol='') {
  const used = new Set();
  const heads = [...pitches].reverse().map(pitch=>{
    const index = part.tuning.findIndex((open,string)=>!used.has(string) && open<=pitch && pitch-open<=5);
    if(index<0) throw new Error('Unplayable library fingering');
    used.add(index);
    return {...frettedPitch(part,index+1,pitch-part.tuning[index]),id:crypto.randomUUID()};
  }).reverse();
  return {id:crypto.randomUUID(),partId:part.id,voice:1,pitches:heads,value:4/beats,dots:0,velocity,chordSymbol};
}

export function repertoireScore(id) {
  const piece = pieces.find(item=>item.id===id);
  if(!piece) throw new RangeError('Unknown library piece');
  const score = newTabScore(piece.title);
  score.bpm = piece.bpm;
  const backing = score.parts[0];
  backing.name = 'Fingerpicked guitar';
  backing.guitarSound = 'nylon';
  if(piece.melody) {
    const lead = makeFrettedPart();
    lead.name = 'Melody guide';
    lead.guitarSound = 'acoustic';
    score.parts.unshift(lead);
  }
  score.measures = piece.harmony.map((chords,index)=>{
    const bar = makeMeasure();
    if(piece.sections?.[index]) bar.rehearsal = piece.sections[index];
    if(piece.melody) {
      let beat=0;
      for(const [pitch,beats] of piece.melody[index]) {
        const accent=beat===0 ? 84 : Number.isInteger(beat) ? 77 : 68;
        bar.events.push(event(score.parts[0],[pitch],beats,accent-(index%2 ? 4 : 0)));
        beat+=beats;
      }
    }
    const last = index===piece.harmony.length-1;
    if(last) bar.barline = 'final';
    if(last && !piece.melody) bar.events.push(event(backing,voicings.C,4,75,'C'));
    else chords.forEach((name,half)=>{
      const [bass,...upper] = voicings[name];
      const symbol=half===0 || chords[0]!==name ? name : '';
      if(last && half===1) {
        bar.events.push(event(backing,[bass,...upper],2,63,symbol));
        return;
      }
      bar.events.push(event(backing,[bass],1,half ? 68 : 76,symbol));
      const brokenChord=id==='twinkle' || id==='mountains' && index>=9 || id==='brother' && index>=4;
      if(brokenChord) {
        bar.events.push(event(backing,upper.slice(0,2),.5,60),
          event(backing,upper.slice(2),.5,half ? 54 : 58));
      } else bar.events.push(event(backing,upper,1,half ? 57 : 63));
    });
    return bar;
  });
  return validateScore(score);
}
