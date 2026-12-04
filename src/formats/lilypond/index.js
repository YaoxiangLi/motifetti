import {addTime,duration,eventDuration,measureSpan} from '../../music/model/score.js';
import {parseLilyPond} from './parser.js';

export {parseLilyPond};

const major=['ces','ges','des','aes','ees','bes','f','c','g','d','a','e','b','fis','cis'];
const minor=['aes','ees','bes','f','c','g','d','a','e','b','fis','cis','gis','dis','ais'];
const clefs={treble:'treble',bass:'bass',alto:'alto',tenor:'tenor',soprano:'soprano',
  treble8va:'treble^8',treble8vb:'treble_8',bass8va:'bass^8',bass8vb:'bass_8'};
const articulations={staccato:'-.',accent:'->',tenuto:'--',fermata:'\\fermata'};
const accidentals=['eses','es','','is','isis'];
const quote=value=>'"'+String(value).replace(/[\r\n]/g,' ').replace(/["\\]/g,'\\$&')+'"';
const writtenPitch=pitch=>pitch.step.toLowerCase()+accidentals[pitch.alter+2]+
  (pitch.octave>=3?"'".repeat(pitch.octave-3):','.repeat(3-pitch.octave));
const skip=({numerator,denominator})=>numerator?'s1*'+numerator+'/'+denominator:'';

function subtotal(left,right) {
  return duration(left.numerator*right.denominator-right.numerator*left.denominator,left.denominator*right.denominator);
}
function note(event,slurEnds) {
  if(event.spacer) return skip(event.spacer);
  const pitched=event.pitches.length;
  const symbol=!pitched?'r':pitched===1?writtenPitch(event.pitches[0]):
    '<'+event.pitches.map(pitch=>writtenPitch(pitch)+(pitch.tie?'~':'')).join(' ')+'>';
  return symbol+event.value+'.'.repeat(event.dots)+
    (pitched===1&&event.pitches[0].tie?'~':'')+
    (articulations[event.articulation]??'')+(event.dynamic?'\\'+event.dynamic:'')+
    (event.ornament==='trill'?'\\trill':'')+(slurEnds.has(event.id)?')':'')+(event.slurTo?'(':'');
}
function writing(events,slurEnds) {
  const result=[];
  let previous,group=[];
  function flush() {
    if(!group.length) return;
    const content=group.join(' ');
    const notes=previous.tuplet?'\\tuplet '+previous.tuplet.actual+'/'+previous.tuplet.normal+' { '+content+' }':content;
    result.push(previous.grace?'\\grace { '+notes+' }':notes);
    group=[];
  }
  const style=event=>[Boolean(event.grace),event.tuplet?.actual,event.tuplet?.normal].join(':');
  for(const event of events) {
    if(previous&&style(previous)!==style(event)) flush();
    previous=event;
    group.push(note(event,slurEnds));
  }
  flush();
  return result;
}

export function lilyPondSource(score) {
  if(typeof score.sourceExtensions?.lilyCurrent==='string') return score.sourceExtensions.lilyCurrent;
  const header=['title = '+quote(score.metadata.title)];
  if(score.metadata.composers?.length) header.push('composer = '+quote(score.metadata.composers.join(', ')));
  const slurEnds=new Set(score.measures.flatMap(measure=>measure.events.filter(event=>event.slurTo).map(event=>event.slurTo)));
  const staves=score.parts.map(part=>{
    const voices=new Set(score.measures.flatMap(measure=>measure.events.filter(event=>event.partId===part.id).map(event=>event.voice)));
    if(!voices.size) voices.add(1);
    const streams=[...voices].sort((a,b)=>a-b).map(voice=>{
      let previous, pendingRepeat=false, alternative=false;
      const lines=[];
      for(const [index,measure] of score.measures.entries()) {
        const output=[];
        if(measure.repeatStart) {
          const last=score.measures.slice(index).find(item=>item.repeatEnd);
          if(!last) throw new Error('The volta repeat needs an ending bar.');
          output.push('\\repeat volta '+last.repeatEnd+' {');
          pendingRepeat=true;
        }
        if(measure.ending===1&&previous?.ending!==1&&pendingRepeat) {
          output.push('} \\alternative { {');alternative=true;
        }
        if(measure.ending===2&&previous?.ending!==2&&alternative) output.push('} {');
        if(!previous||measure.beats!==previous.beats||measure.unit!==previous.unit) output.push('\\time '+measure.beats+'/'+measure.unit);
        const bpm=measure.tempo??(!previous?score.bpm:null);
        if(bpm) output.push('\\tempo 4 = '+bpm);
        if(measure.key!=null||!previous) {
          const key=measure.key??score.key;
          const mode=measure.lilyMinor?minor:major;
          output.push('\\key '+mode[key+7]+(measure.lilyMinor?' \\minor':' \\major'));
        }
        const clef=measure.clefs?.[part.id]??(!previous?part.clef:null);
        if(clef&&Object.hasOwn(clefs,clef)) output.push('\\clef '+quote(clefs[clef]));
        if(measure.pickup) {
          const shape=[1,2,4,8,16,32,64].flatMap(value=>[0,1,2].map(dots=>({value,dots}))).find(shape=>{
            const span=eventDuration(shape);
            return span.numerator===measure.pickup.numerator&&span.denominator===measure.pickup.denominator;
          });
          if(!shape) throw new Error('LilyPond export requires a pickup expressible as one dotted or undotted note.');
          output.push('\\partial '+shape.value+'.'.repeat(shape.dots));
        }
        const events=measure.events.filter(event=>event.partId===part.id&&event.voice===voice);
        output.push(...writing(events,slurEnds));
        const used=events.reduce((sum,event)=>addTime(sum,eventDuration(event)),duration(0,1));
        const tail=skip(subtotal(measureSpan(measure),used));
        if(tail) output.push(tail);
        if(measure.barline==='double'||measure.barline==='final') output.push('\\bar '+quote(measure.barline==='double'?'||':'|.'));
        output.push('|');
        if(alternative&&measure.ending===2&&score.measures[index+1]?.ending!==2) {output.push('} }');alternative=false;pendingRepeat=false;}
        if(measure.repeatEnd&&pendingRepeat&&!alternative) {output.push('}');pendingRepeat=false;}
        lines.push('        '+output.join(' '));
        previous=measure;
      }
      return '{\n'+lines.join('\n')+'\n      }';
    });
    const lyrics=score.measures.flatMap(m=>m.events.filter(e=>e.partId===part.id&&e.voice===Math.min(...voices)&&e.pitches.length&&!e.grace));
    const stanza=lyrics.some(e=>e.lyric)?' \\addlyrics { '+lyrics.map(e=>e.lyric?quote(e.lyric):'_').join(' ')+' }':'';
    return '    \\new Staff \\with { instrumentName = '+quote(part.name)+' } '+
      (streams.length===1?streams[0]:'<<\n      '+streams.map(stream=>'\\new Voice '+stream).join('\n      ')+'\n    >>')+stanza;
  });
  return '\\version "2.24.0"\n\\language "nederlands"\n\\header {\n  '+header.join('\n  ')+
    '\n}\n\\score {\n  <<\n'+staves.join('\n')+'\n  >>\n  \\layout { }\n  \\midi { }\n}\n';
}

export const lilyPond={
  id:'lilypond',extension:'.ly',
  probe:file=>/\.ly$/i.test(file.name),
  async import(file) {
    if(file.size>512*1024) throw new Error('Choose a LilyPond file smaller than 512 KB.');
    return parseLilyPond(await file.text());
  },
  export:score=>new Blob([lilyPondSource(score)],{type:'text/plain;charset=utf-8'})
};
