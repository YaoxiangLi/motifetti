import {fretFor} from '../music/model/instruments.js';
import {clefs, clefAt} from '../music/model/clefs.js';
import {zipSync, unzipSync, strToU8, strFromU8} from './vendor/fflate.js';
import {editableScore, makePart, makeMeasure, measureSpan, eventDuration, timeNumber, validateScore, cleanTies, midiPitch} from '../music/model/score.js';
import {xmlChildren as children, xmlChild as child, xmlText as text, xmlNumber as number, escapeXML as esc, parseXML, id, fillRest, wholeDuration, midiToWritten} from './timing.js';

const types = ['whole','half','quarter','eighth','16th','32nd','64th'];
const dynamics = ['pp','p','mp','mf','f','ff'];
const whole = 4 * 161280;

function noteFromXML(node, partId, voice) {
  const value = 2 ** types.indexOf(text(node,'type') ?? (child(child(node,'rest'),'measure')?'whole':'quarter'));
  const adjustment=child(node,'time-modification');
  const pitch=child(node,'pitch');
  const unpitched=child(node,'unpitched');
  const notation=child(node,'notations');
  const articulation=child(notation,'articulations')?.firstElementChild?.localName;
  const notehead=pitch||unpitched ? {
    id:id(),step:text(pitch,'step') ?? text(unpitched,'display-step') ?? 'C',
    alter:number(pitch,'alter',0),octave:number(pitch,'octave',number(unpitched,'display-octave',4))
  } : null;
  return {id:id(),partId,voice,value,dots:children(node,'dot').length,grace:Boolean(child(node,'grace')),
    pitches:notehead?[notehead]:[], velocity:Math.max(1,Math.min(127,Math.round(Number(node.getAttribute('dynamics') ?? 90)))),
    tuplet:adjustment?{actual:number(adjustment,'actual-notes'),normal:number(adjustment,'normal-notes')}:null,
    lyric:text(child(node,'lyric'),'text') ?? '',
    articulation:child(notation,'fermata')?'fermata':articulation ?? '',
    ornament:child(child(notation,'ornaments'),'trill-mark')?'trill':'',
    drum:unpitched?38:null};
}

export function readMusicXML(source) {
  const root=parseXML(source);
  if(!['score-partwise','score-timewise'].includes(root.localName)) throw new Error('Choose a MusicXML score.');
  const score=editableScore(text(child(root,'work'),'work-title') ?? text(root,'movement-title') ?? 'Imported MusicXML');
  score.parts=[]; score.measures=[];
  score.metadata.composers=children(child(root,'identification'),'creator').filter(node=>node.getAttribute('type')==='composer')
    .map(node=>node.textContent.trim());
  const messages=new Set(['Unsupported source markings and layout remain available in the original MusicXML attached to the Motifetti project.']);
  const allParts=children(child(root,'part-list'),'score-part');
  const input=root.localName==='score-partwise'?children(root,'part').map(part=>({id:part.id,bars:children(part,'measure')})):
    allParts.map(part=>({id:part.id,bars:children(root,'measure').map(measure=>{
      const copy=measure.cloneNode(false);
      const content=children(measure,'part').find(item=>item.id===part.id);
      if(content) copy.append(...Array.from(content.children).map(item=>item.cloneNode(true)));
      return copy;
    })}));
  const extras=new Set(['direction','harmony','print','attributes','note','backup','forward','barline']);
  for(const [partIndex,item] of input.entries()) {
    let divisions=1, beats=4, unit=4;
    const staffParts=new Map();
    const label=text(allParts.find(entry=>entry.id===item.id),'part-name') ?? 'Part '+(partIndex+1);
    const pendingTies=new Map(), pendingSlurs=new Map();
    function staffPart(staff) {
      if(!staffParts.has(staff)) {
        const part=makePart(staff===1?label:label+' · '+staff,staff===2?'bass':'treble');
        if(staff===2 && staffParts.get(1)) part.grandStaffOf=staffParts.get(1).id;
        staffParts.set(staff,part);
        score.parts.push(part);
      }
      return staffParts.get(staff);
    }
    staffPart(1);
    for(const [index,bar] of item.bars.entries()) {
      const attrs=child(bar,'attributes');
      divisions=number(attrs,'divisions',divisions);
      if(!Number.isSafeInteger(divisions)||divisions<=0) throw new Error('Invalid MusicXML divisions.');
      beats=number(child(attrs,'time'),'beats',beats);
      unit=number(child(attrs,'time'),'beat-type',unit);
      const measure=score.measures[index] ??= makeMeasure(beats,unit);
      const key=number(child(attrs,'key'),'fifths',null);
      if(key!==null && (partIndex===0 || measure.key==null)) measure.key=key;

      const staves=number(attrs,'staves',1);
      if(!Number.isInteger(staves)||staves<1||staves>32) throw new Error('Unsupported MusicXML staff count.');
      for(let i=1;i<=staves;i++) staffPart(i);
      for(const clef of children(attrs,'clef')) {
        const part=staffPart(Number(clef.getAttribute('number') ?? 1));
        const sign=text(clef,'sign');
        const entry=Object.entries(clefs).find(([,spec])=>spec.sign===sign &&
          (sign==='percussion'||spec.line===number(clef,'line',spec.line)) &&
          (spec.octave ?? 0)===number(clef,'clef-octave-change',0));
        if(!entry) {
          messages.add('An unsupported MusicXML clef remains in the original source.');
        } else if(index===0) part.clef=entry[0];
        else {
          measure.clefs ??= {};
          measure.clefs[part.id]=entry[0];
        }
      }
      for(const transposition of children(attrs,'transpose')) {
        const staff=transposition.getAttribute('number');
        const shift=number(transposition,'chromatic',0)+12*number(transposition,'octave-change',0);
        const parts=staff?[staffPart(Number(staff))]:staffParts.values();
        if(index===0) for(const part of parts) part.transpose=shift;
        else if([...parts].some(part=>part.transpose!==shift)) messages.add('A mid-score transposition change remains in the original MusicXML.');
      }
      for(const details of children(attrs,'staff-details')) {
        const tunings=children(details,'staff-tuning').sort((a,b)=>Number(b.getAttribute('line'))-Number(a.getAttribute('line')));
        if(!tunings.length) continue;
        const part=staffPart(Number(details.getAttribute('number') ?? 1));
        part.tuning=tunings.map(tuning=>midiPitch({step:text(tuning,'tuning-step'),alter:number(tuning,'tuning-alter',0),
          octave:number(tuning,'tuning-octave',4)}));
        part.capo=number(details,'capo',0);
      }
      let at=0, lastAt=0, maximum=0;
      const lanes=new Map(), lastEvents=new Map();
      let chordSymbol='', activeDynamic='';
      for(const element of Array.from(bar.children)) {
        const kind=element.localName;
        if(!extras.has(kind)) messages.add('The file contains unsupported MusicXML markings.');
        if(kind==='backup'||kind==='forward') {
          at+=(kind==='backup'?-1:1)*number(element,'duration',0);
          if(at<0) throw new Error('MusicXML moves before the beginning of a measure.');
        }
        if(kind==='print' && partIndex===0) {
          if(element.getAttribute('new-page')==='yes') measure.breakBefore='page';
          else if(element.getAttribute('new-system')==='yes') measure.breakBefore='system';
        }
        if(kind==='barline') {
          const repeat=child(element,'repeat'), ending=child(element,'ending');
          if(repeat?.getAttribute('direction')==='forward') measure.repeatStart=true;
          if(repeat?.getAttribute('direction')==='backward') measure.repeatEnd=Math.min(8,Number(repeat.getAttribute('times') ?? 2));
          const endingNumber=Number(ending?.getAttribute('number'));
          if([1,2].includes(endingNumber)) measure.ending=endingNumber;
          const style=text(element,'bar-style');
          if(style==='light-heavy') measure.barline='final';
          if(style==='light-light') measure.barline='double';
        }
        if(kind==='direction') {
          const tempo=Number(child(element,'sound')?.getAttribute('tempo'));
          const type=child(element,'direction-type');
          if(tempo>=20&&tempo<=300) {
            if(at) messages.add('Mid-measure tempo was moved to the measure boundary.');
            measure.tempo=Math.round(tempo);
          }
          if(text(type,'rehearsal')) measure.rehearsal=text(type,'rehearsal');
          const dynamic=child(type,'dynamics')?.firstElementChild?.localName;
          if(dynamics.includes(dynamic)) activeDynamic=dynamic;
        }
        if(kind==='harmony') {
          const rootNote=child(element,'root');
          const kind=child(element,'kind');
          chordSymbol=(text(rootNote,'root-step') ?? '')+({'-1':'♭',0:'',1:'♯'}[number(rootNote,'root-alter',0)] ?? '')+
            (kind?.getAttribute('text') ?? ({major:'',minor:'m',dominant:'7','major-seventh':'maj7','minor-seventh':'m7'}[kind?.textContent] ?? kind?.textContent ?? ''));
        }
        if(kind!=='note') continue;
        const staff=number(element,'staff',1);
        const voice=Number(text(element,'voice') ?? 1);
        const part=staffPart(staff);
        const lane=part.id+':'+voice;
        const entry=noteFromXML(element,part.id,voice);
        const durationTicks=number(element,'duration',0);
        const chord=Boolean(child(element,'chord'));
        if(!chord) lastAt=at;
        const onset=lastAt;
        const end=onset+durationTicks;
        maximum=Math.max(maximum,end);
        if(!chord && !entry.grace) at=end;
        if(!entry.grace && !child(element,'type')) {
          const match=types.findIndex((_,i)=>4*divisions/2**i===durationTicks);
          if(match>=0) entry.value=2**match;
        }
        const full=Boolean(child(element,'rest')?.getAttribute('measure')==='yes');
        if(full && !entry.pitches.length) {
          if(!chord) lanes.set(lane,end);
          continue;
        }
        if(!chord) {
          const cursor=lanes.get(lane) ?? 0;
          if(onset<cursor) throw new Error('Overlapping MusicXML notes in one voice require separate voices.');
          fillRest(measure,part.id,voice,onset-cursor,4*divisions);
          entry.dynamic=activeDynamic;
          activeDynamic='';
          entry.chordSymbol=chordSymbol;
          chordSymbol='';
          measure.events.push(entry);
          lastEvents.set(lane,entry);
          lanes.set(lane,end);
          if(!entry.grace && Math.abs(timeNumber(eventDuration(entry))*4*divisions-durationTicks)>1e-7) {
            throw new Error('A MusicXML note has a written length that differs from its timing. Normalize that rhythm before importing.');
          }
        } else {
          const previous=lastEvents.get(lane);
          if(!previous || !entry.pitches[0]) throw new Error('MusicXML chord is missing a first note.');
          previous.pitches.push(entry.pitches[0]);
        }
        const head=entry.pitches[0];
        if(head) {
          const technical=child(child(element,'notations'),'technical');
          const string=number(technical,'string',0), fret=number(technical,'fret',null);
          if(string && fret!==null) {
            try {
              if(fret!==fretFor(midiPitch(head),string,part.tuning,part.capo)) throw new Error('Mismatch');
              Object.assign(head,{string,fret});
            } catch {
              messages.add('A string or fret position did not match the written pitch and remains in the source.');
            }
          }
          const pitchKey=lane+':'+head.step+head.alter+':'+head.octave;
          const marks=[...children(element,'tie'),...children(child(element,'notations'),'tied')].map(mark=>mark.getAttribute('type'));
          if(marks.includes('stop') && pendingTies.has(pitchKey)) pendingTies.get(pitchKey).tie=head.id;
          pendingTies.delete(pitchKey);
          if(marks.includes('start')) pendingTies.set(pitchKey,head);
          for(const slur of children(child(element,'notations'),'slur')) {
            const key=lane+':'+(slur.getAttribute('number') ?? '1');
            if(slur.getAttribute('type')==='start') pendingSlurs.set(key,lastEvents.get(lane));
            if(slur.getAttribute('type')==='stop' && pendingSlurs.has(key)) {
              pendingSlurs.get(key).slurTo=lastEvents.get(lane).id;
              pendingSlurs.delete(key);
            }
          }
        }
      }
      if(partIndex===0 && maximum>0 && maximum<beats*4*divisions/unit &&
        (bar.getAttribute('implicit')==='yes'||index===0)) measure.pickup=wholeDuration(maximum,4*divisions);
    }
  }
  score.bpm=score.measures[0]?.tempo ?? score.bpm;
  // Existing notation exposes adjacent slurs. Keep unsupported source relationships in the original payload.
  for(const measure of score.measures) for(const entry of measure.events) {
    if(entry.slurTo) {
      const lane=measure.events.filter(item=>item.partId===entry.partId&&item.voice===entry.voice);
      const next=lane[lane.indexOf(entry)+1] ?? score.measures[score.measures.indexOf(measure)+1]?.events.find(item=>item.partId===entry.partId&&item.voice===entry.voice);
      if(next?.id!==entry.slurTo) {delete entry.slurTo;messages.add('Long slurs remain in the attached original MusicXML.');}
    }
  }
  cleanTies(score);
  score.sourceExtensions={format:'musicxml',original:source,warnings:[...messages]};
  return validateScore(score);
}

const tag=(name,value)=>'<'+name+'>'+esc(value)+'</'+name+'>';

export function writeMusicXML(score) {
  validateScore(score);
  const incomingTies=new Set(), incomingSlurs=new Set();
  for(const measure of score.measures) for(const event of measure.events) {
    if(event.slurTo) incomingSlurs.add(event.slurTo);
    for(const head of event.pitches) if(head.tie) incomingTies.add(head.tie);
  }
  const groups=[];
  for(const part of score.parts) {
    const parent=groups.find(group=>group[0].id===part.grandStaffOf);
    if(parent) parent.push(part);
    else groups.push([part]);
  }
  const parts=groups.map(([part],i)=>'<score-part id="P'+(i+1)+'">'+tag('part-name',part.name)+'</score-part>').join('');
  const bars=groups.map((group,i)=>{
    let key=score.key;
    return '<part id="P'+(i+1)+'">'+score.measures.map((measure,j)=>{
      key=measure.key ?? key;
      const scaled=value=>{
        const ticks=timeNumber(value)*whole;
        if(Math.abs(ticks-Math.round(ticks))>1e-7) throw new Error('A score duration cannot be represented in MusicXML.');
        return Math.round(ticks);
      };
      const multiple=group.length>1;
      const staffNumber=index=>multiple?' number="'+(index+1)+'"':'';
      const clefAttributes=group.map((part,index)=>{
        const {sign,line,octave}=clefs[clefAt(score,part,measure)];
        return '<clef'+staffNumber(index)+'>'+tag('sign',sign)+tag('line',line)+
          (octave?tag('clef-octave-change',octave):'')+'</clef>';
      }).join('');
      const transpositions=group.map((part,index)=>part.transpose?
        '<transpose'+staffNumber(index)+'>'+tag('chromatic',part.transpose)+'</transpose>':'').join('');
      const staffDetails=group.map((part,index)=>{
        if(!part.tuning) return '';
        const lines=part.tuning.map((midi,string)=>{
          const {step,alter,octave}=midiToWritten(midi);
          return '<staff-tuning line="'+(part.tuning.length-string)+'">'+tag('tuning-step',step)+
            (alter?tag('tuning-alter',alter):'')+tag('tuning-octave',octave)+'</staff-tuning>';
        }).reverse().join('');
        return '<staff-details'+staffNumber(index)+'>'+lines+
          (part.capo?tag('capo',part.capo):'')+'</staff-details>';
      }).join('');
      const attrs='<attributes>'+tag('divisions',whole/4)+'<key>'+tag('fifths',key)+'</key><time>'+tag('beats',measure.beats)+
        tag('beat-type',measure.unit)+'</time>'+(multiple?tag('staves',group.length):'')+clefAttributes+staffDetails+transpositions+'</attributes>';
      let out='<measure number="'+(j+1)+'"'+(measure.pickup?' implicit="yes"':'')+'>';
      if(measure.breakBefore) out+='<print new-'+(measure.breakBefore==='page'?'page':'system')+'="yes"/>';
      out+=attrs;
      if(measure.repeatStart) out+='<barline location="left"><repeat direction="forward"/></barline>';
      const bpm=measure.tempo ?? (j===0?score.bpm:null);
      if(bpm) out+='<direction><direction-type><metronome><beat-unit>quarter</beat-unit>'+tag('per-minute',bpm)+
        '</metronome></direction-type><sound tempo="'+bpm+'"/></direction>';
      if(measure.rehearsal) out+='<direction><direction-type>'+tag('rehearsal',measure.rehearsal)+'</direction-type></direction>';
      let ticks=0;
      for(const [staffIndex,part] of group.entries()) {
        const events=measure.events.filter(event=>event.partId===part.id);
        const voices=[...new Set(events.map(event=>event.voice))].sort((a,b)=>a-b);
        const staff=multiple?tag('staff',staffIndex+1):'';
        if(!voices.length) voices.push(1);
        for(const voice of voices) {
          if(ticks) out+='<backup>'+tag('duration',ticks)+'</backup>';
          ticks=0;
          if(!events.length) {
            ticks=scaled(measureSpan(measure));
            out+='<note><rest measure="yes"/>'+tag('duration',ticks)+'<voice>1</voice>'+staff+'</note>';
          }
          for(const event of events.filter(entry=>entry.voice===voice)) {
            if(dynamics.includes(event.dynamic)) out+='<direction><direction-type><dynamics><'+event.dynamic+'/></dynamics></direction-type></direction>';
            if(event.chordSymbol) {
              const symbol=/^([A-G])([#♯b♭]?)(.*)$/.exec(event.chordSymbol);
              if(symbol) {
                const [,step,alter,suffix]=symbol;
                const kind=({'':'major',m:'minor',7:'dominant',maj7:'major-seventh',m7:'minor-seventh'})[suffix] ?? 'other';
                out+='<harmony><root>'+tag('root-step',step)+(alter?tag('root-alter','b♭'.includes(alter)?-1:1):'')+
                  '</root><kind text="'+esc(suffix)+'">'+kind+'</kind></harmony>';
              }
            }
            const length=scaled(eventDuration(event));
            ticks+=length;
            for(const [index,pitch] of (event.pitches.length?event.pitches:[null]).entries()) {
              const tieIn=pitch&&incomingTies.has(pitch.id), tieOut=pitch?.tie;
              const ties=(tieIn?'<tie type="stop"/>':'')+(tieOut?'<tie type="start"/>':'');
              const written=event.drum && pitch ? '<unpitched>'+tag('display-step',pitch.step)+tag('display-octave',pitch.octave)+'</unpitched>' :
                pitch ? '<pitch>'+tag('step',pitch.step)+(pitch.alter?tag('alter',pitch.alter):'')+tag('octave',pitch.octave)+'</pitch>' : '<rest/>';
              let marks=(tieIn?'<tied type="stop"/>':'')+(tieOut?'<tied type="start"/>':'');
              if(!index) {
                if(incomingSlurs.has(event.id)) marks+='<slur type="stop" number="1"/>';
                if(event.slurTo) marks+='<slur type="start" number="1"/>';
                if(event.articulation==='fermata') marks+='<fermata/>';
                if(['staccato','accent','tenuto'].includes(event.articulation)) marks+='<articulations><'+event.articulation+'/></articulations>';
                if(event.ornament==='trill') marks+='<ornaments><trill-mark/></ornaments>';
              }
              if(pitch?.string) marks+='<technical>'+tag('string',pitch.string)+tag('fret',pitch.fret)+'</technical>';
              out+='<note dynamics="'+event.velocity+'">'+(event.grace?'<grace/>':'')+(index?'<chord/>':'')+written+
                (event.grace?'':tag('duration',length))+ties+tag('voice',voice)+tag('type',types[Math.log2(event.value)])+
                '<dot/>'.repeat(event.dots)+(event.tuplet?'<time-modification>'+tag('actual-notes',event.tuplet.actual)+tag('normal-notes',event.tuplet.normal)+'</time-modification>':'')+
                staff+(marks?'<notations>'+marks+'</notations>':'')+(!index&&event.lyric?'<lyric>'+tag('text',event.lyric)+'</lyric>':'')+'</note>';
            }
        }
      }
      }
      if(measure.repeatEnd||measure.barline||measure.ending) out+='<barline location="right">'+
        (measure.barline?tag('bar-style',({final:'light-heavy',double:'light-light',single:'regular'})[measure.barline] ?? 'regular'):'')+
        (measure.ending?'<ending number="'+measure.ending+'" type="stop"/>':'')+
        (measure.repeatEnd?'<repeat direction="backward" times="'+measure.repeatEnd+'"/>':'')+'</barline>';
      return out+'</measure>';
    }).join('')+'</part>';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><work>'+tag('work-title',score.metadata.title)+
    '</work>'+(score.metadata.composers?.length?'<identification>'+score.metadata.composers.map(value=>
      '<creator type="composer">'+esc(value)+'</creator>').join('')+'</identification>':'')+'<part-list>'+parts+'</part-list>'+bars+'</score-partwise>';
}

async function xmlFromFile(file) {
  const prefix=new Uint8Array(await file.slice(0,4).arrayBuffer());
  if(prefix[0]!==80 || prefix[1]!==75) return file.text();
  let size=0;
  const archive=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    if(entry.name==='META-INF/container.xml'||entry.name.endsWith('.xml')||entry.name.endsWith('.musicxml')) {
      size+=entry.originalSize;
      if(size>32*1024*1024) throw new Error('The compressed score expands beyond the supported size.');
      return true;
    }
    return false;
  }});
  const container=archive['META-INF/container.xml'];
  if(!container) throw new Error('Compressed MusicXML is missing its container manifest.');
  const path=parseXML(strFromU8(container)).querySelector('rootfile')?.getAttribute('full-path');
  if(!path || !Object.hasOwn(archive,path)) throw new Error('Compressed MusicXML is missing its root score.');
  return strFromU8(archive[path]);
}

export const musicXML={
  id:'musicxml', extension:'.musicxml',
  async probe(file) {return /<score-(partwise|timewise)[\s>]/.test(await file.slice(0,16000).text()) || /\.mxl$/i.test(file.name);},
  async import(file) {return readMusicXML(await xmlFromFile(file));},
  export(score) {return new Blob([writeMusicXML(score)],{type:'application/vnd.recordare.musicxml+xml'});}
};
export const compressedMusicXML={
  id:'mxl',extension:'.mxl',
  export(score) {
    const container='<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>';
    return new Blob([zipSync({mimetype:[strToU8('application/vnd.recordare.musicxml'),{level:0}],
      'META-INF/container.xml':strToU8(container),'score.musicxml':strToU8(writeMusicXML(score))})],
    {type:'application/vnd.recordare.musicxml'});
  }
};
