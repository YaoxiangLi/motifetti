import {editableScore, makePart, makeMeasure, cleanTies, validateScore, duration, eventDuration,
  addTime, compareTime, measureSpan, midiPitch, noteValues} from '../music/model/score.js';
import {clefAt} from '../music/model/clefs.js';
import {midiToWritten,id} from './timing.js';

function alphaTab() {
  const file='vendor/alphatab/alphaTab.core.min.mjs';
  const base=typeof document==='undefined' ? new URL(/* @vite-ignore */ '../../public/',import.meta.url) : document.baseURI;
  return import(/* @vite-ignore */ new URL(file,base).href);
}
const extensionPattern=/\.(gp3|gp4|gp5|gpx|gp|gp8)$/i;
const clefs=['percussion','tenor','alto','bass','treble'];
const velocities=[24,32,48,64,80,96,112,124];
const notesDynamics=['pp','pp','p','mp','mf','f','ff','ff'];
const soundPrograms={nylon:24,acoustic:25,clean:27,drive:30,bass:33};
const noteFlags={legato:'isHammerPullOrigin',palmMute:'isPalmMute',letRing:'isLetRing',dead:'isDead',ghost:'isGhost'};
function mappedIndex(value,values) {
  return Math.max(0,values.indexOf(value));
}

const clamp=(value,min,max)=>Math.max(min,Math.min(max,Math.round(value)));
const asClef=bar=>({
  'treble:1':'treble8va','treble:3':'treble8vb','bass:1':'bass8va','bass:3':'bass8vb'
})[(clefs[bar.clef] ?? 'treble')+':'+bar.clefOttava] ?? clefs[bar.clef] ?? 'treble';

const noteEffects=['isHammerPullOrigin','isPalmMute','isLetRing','isDead','isGhost','isStaccato',
  'harmonicType','harmonicValue','slideInType','slideOutType','vibrato','accentuated','leftHandFinger','rightHandFinger'];
const beatEffects=['isPalmMute','isLetRing','brushType','brushDuration','fade','slap','pop','tap','vibrato','rasgueado','pickStroke','wahPedal'];
const copyFields=(source,fields)=>Object.fromEntries(fields.filter(field=>source[field]!=null).map(field=>[field,source[field]]));

function originalBase64(bytes) {
  let result='';
  const block=12288;
  for(let i=0;i<bytes.length;i+=block) result+=btoa(String.fromCharCode(...bytes.subarray(i,i+block)));
  return result;
}

export function originalGuitarPro(score) {
  const source=score.sourceExtensions;
  if(source?.format!=='guitar-pro'||typeof source.original!=='string') return null;
  return {body:Uint8Array.from(atob(source.original),character=>character.charCodeAt(0)),extension:source.extension};
}

function importPitch(note,staff) {
  const input=note.calculateRealValue(false,false);
  const playable=note.isStringed && staff.tuning.length>=4 && note.fret>=0 && note.fret<=24;
  const head=midiToWritten(clamp(input,12,127));
  if(playable) Object.assign(head,{string:staff.tuning.length-note.string+1,fret:note.fret});
  head.guitarPro=copyFields(note,noteEffects);
  if(note.bendPoints?.length) head.guitarPro.bendPoints=note.bendPoints.map(point=>({offset:point.offset,value:point.value}));
  if(note.isPercussion) head.drum=clamp(note.realValue,0,127);
  return head;
}

export async function importGuitarPro(bytes, extension='.gp') {
  const sdk=await alphaTab();
  let input;
  try {input=sdk.importer.ScoreLoader.loadScoreFromBytes(bytes);}
  catch {throw new Error('alphaTab could not decode this Guitar Pro project. Check the file format or try a fresh export.');}
  const score=editableScore(input.title || 'Imported Guitar Pro');
  score.metadata.composers=input.music?[input.music]:[];
  score.metadata.artist=input.artist;
  score.bpm=clamp(input.tempo || 120,20,300);
  score.parts=[];
  const warnings=new Set(['The original Guitar Pro file is stored with the Motifetti score. Some source effects and layout are available only in the original.']);
  score.measures=input.masterBars.map(master=>{
    const measure=makeMeasure(master.timeSignatureNumerator,master.timeSignatureDenominator);
    const automation=master.tempoAutomation;
    if(automation?.ratioPosition>0) warnings.add('A tempo change within a bar was moved to the bar boundary.');
    if(automation) measure.tempo=clamp(automation.value,20,300);
    if(master.tempoAutomations.length>1) warnings.add('Additional tempo changes within a bar remain in the original file.');
    measure.repeatStart=master.isRepeatStart;
    if(master.repeatCount>1) measure.repeatEnd=clamp(master.repeatCount,2,8);
    if(master.alternateEndings===1 || master.alternateEndings===2) measure.ending=master.alternateEndings;
    if(master.isDoubleBar) measure.barline='double';
    if(master.section) measure.rehearsal=master.section.marker || master.section.text;
    if(master.isAnacrusis) {
      const pickup=master.calculateDuration();
      if(pickup>0&&pickup<master.calculateDuration(false)) measure.pickup=duration(pickup,3840);
    }
    return measure;
  });
  const noteIds=new Map(), links=[], overflow=new Map();
  for(const track of input.tracks) {
    let upper;
    for(const [staffIndex,staff] of track.staves.entries()) {
      const part=makePart(track.name+(staffIndex?' · '+(staffIndex+1):''),asClef(staff.bars[0] ?? {clef:4}));
      if(!staffIndex) upper=part;
      else if(upper && staffIndex===1) part.grandStaffOf=upper.id;
      part.program=track.playbackInfo.program;
      part.midiChannel=track.playbackInfo.primaryChannel;
      part.gain=clamp(track.playbackInfo.volume,0,16)/16;
      part.pan=clamp(track.playbackInfo.balance,0,16)/8-1;
      part.mute=track.playbackInfo.isMute;
      part.solo=track.playbackInfo.isSolo;
      part.transpose=clamp(-staff.transpositionPitch,-48,48);
      if(staff.tuning.length>=4&&staff.tuning.length<=12) Object.assign(part,{fretted:staff.showTablature,tuning:[...staff.tuning],capo:staff.capo});
      if(staff.isPercussion) part.clef='percussion';
      score.parts.push(part);
      let previousClef=part.clef;
      for(const [barIndex,bar] of staff.bars.entries()) {
        const measure=score.measures[barIndex];
        if(!measure) break;
        const clef=staff.isPercussion?'percussion':asClef(bar);
        if(clef!==previousClef) {
          measure.clefs ??= {};
          measure.clefs[part.id]=clef;
          previousClef=clef;
        }
        if(score.parts.length===1 && Number.isInteger(bar.keySignature) && Math.abs(bar.keySignature)<=7) {
          measure.key=bar.keySignature;
        }
        for(const [voiceIndex,voice] of bar.voices.entries()) {
          if(voice.isEmpty) continue;
          if(voiceIndex>=8) throw new Error('A Guitar Pro track contains more than eight editable voices.');
          let offset=duration(0,1);
          let target=measure, extra=0;
          for(const beat of voice.beats) {
            if(beat.isEmpty || (beat.isFullBarRest && !beat.notes.length)) continue;
            if(!noteValues.includes(beat.duration)) throw new Error('This Guitar Pro score uses a duration outside whole through 64th notes.');
            const grace=beat.graceType!==sdk.model.GraceType.None && beat.notes.length>0;
            const event={id:id(),partId:part.id,voice:voiceIndex+1,value:grace?Math.max(8,beat.duration):beat.duration,
              dots:clamp(beat.dots,0,2),grace,pitches:[],velocity:velocities[beat.dynamics] ?? 80,
              dynamic:beat.showDynamics?notesDynamics[beat.dynamics] ?? '':'',lyric:beat.lyrics?.[0] ?? '',
              chordSymbol:beat.chord?.name ?? '',articulation:beat.fermata?'fermata':'',
              tuplet:beat.hasTuplet?{actual:beat.tupletNumerator,normal:beat.tupletDenominator}:null,
              guitarPro:copyFields(beat,beatEffects),sourceBeat:[track.index,staffIndex,barIndex,voiceIndex,beat.index]};
            if(beat.tremoloPicking?.marks) event.guitarPro.tremoloMarks=beat.tremoloPicking.marks;
            if(beat.whammyBarPoints?.length) event.guitarPro.whammy=beat.whammyBarPoints.map(point=>({offset:point.offset,value:point.value}));
            const length=eventDuration(event);
            let end=addTime(offset,length);
            if(compareTime(end,measureSpan(target))>0) {
              const continued=overflow.get(barIndex) ?? [];
              target=continued[extra] ??= makeMeasure(measure.beats,measure.unit);
              extra++;
              overflow.set(barIndex,continued);
              offset=duration(0,1);
              end=length;
              warnings.add('Overfull Guitar Pro bars were continued in additional measures.');
              if(compareTime(end,measureSpan(target))>0) {
                warnings.add('An individual duration exceeds the measure meter and remains in the original file.');
                continue;
              }
            }
            for(const note of beat.notes) {
              const head=importPitch(note,staff);
              event.pitches.push(head);
              noteIds.set(note,head.id);
              if(note.tieDestination) links.push([head,note.tieDestination]);
              if(note.isDead) event.articulation='staccato';
              if(note.isStaccato) event.articulation='staccato';
              if(note.isTrill) event.ornament='trill';
            }
            target.events.push(event);
            offset=end;
          }
        }
      }
    }
  }
  score.measures=score.measures.flatMap((measure,index)=>[measure,...(overflow.get(index) ?? [])]);
  for(const [head,target] of links) if(noteIds.has(target)) head.tie=noteIds.get(target);
  cleanTies(score);
  score.sourceExtensions={format:'guitar-pro',extension,original:originalBase64(bytes),warnings:[...warnings]};
  return validateScore(score);
}

function modelClef(name,sdk) {
  const base=name.replace(/8v[ab]$/,'');
  const clef={percussion:0,tenor:1,alto:2,bass:3,treble:4}[base] ?? 4;
  const ottava=name.endsWith('8va')?sdk.model.Ottavia._8va:name.endsWith('8vb')?sdk.model.Ottavia._8vb:sdk.model.Ottavia.Regular;
  return {clef,clefOttava:ottava};
}

export function buildAlphaTabScore(score,sdk,settings=new sdk.Settings()) {
  validateScore(score);
  const {model}=sdk;
  const output=new model.Score();
  output.title=score.metadata.title;
  output.music=score.metadata.composers?.join(', ') ?? '';
  output.artist=score.metadata.artist ?? '';
  const tieTargets=new Set(score.measures.flatMap(measure=>measure.events.flatMap(event=>event.pitches.map(head=>head.tie).filter(Boolean))));
  for(const [index,measure] of score.measures.entries()) {
    const master=new model.MasterBar();
    master.timeSignatureNumerator=measure.beats;
    master.timeSignatureDenominator=measure.unit;
    master.isAnacrusis=Boolean(measure.pickup);
    master.isRepeatStart=Boolean(measure.repeatStart);
    master.repeatCount=measure.repeatEnd ?? 0;
    master.alternateEndings=measure.ending ?? 0;
    master.isDoubleBar=measure.barline==='double';
    if(measure.rehearsal) {
      master.section=new model.Section();
      master.section.marker=measure.rehearsal;
    }
    const bpm=measure.tempo ?? (index===0?score.bpm:null);
    if(bpm) master.tempoAutomations.push(model.Automation.buildTempoAutomation(false,0,bpm,2));
    output.addMasterBar(master);
  }
  const slurs=[],firstNotes=new Map();
  const groups=[];
  for(const part of score.parts) {
    const parent=groups.find(group=>group[0].id===part.grandStaffOf);
    if(parent) parent.push(part);
    else groups.push([part]);
  }
  for(const [index,group] of groups.entries()) {
    const track=new model.Track();
    track.name=group[0].name;
    Object.assign(track.playbackInfo,{program:soundPrograms[group[0].guitarSound] ?? group[0].program ?? (group[0].fretted?24:0),
      volume:clamp(group[0].gain*16,0,16),balance:clamp((group[0].pan+1)*8,0,16),
      isMute:group[0].mute,isSolo:group[0].solo,primaryChannel:group[0].midiChannel ?? index%16,secondaryChannel:(index+1)%16});
    output.addTrack(track);
    track.ensureStaveCount(group.length);
    for(const [staffIndex,part] of group.entries()) {
      const staff=track.staves[staffIndex];
      if(part.tuning) staff.stringTuning=new model.Tuning('',[...part.tuning]);
      staff.capo=part.capo ?? 0;
      staff.isPercussion=part.clef==='percussion';
      staff.showTablature=Boolean(part.tuning);
      staff.showStandardNotation=true;
      staff.transpositionPitch=-part.transpose;
      if(part.fretted&&part.clef==='treble8vb') staff.displayTranspositionPitch=-12;
      let key=score.key;
      for(const measure of score.measures) {
        const bar=new model.Bar();
        Object.assign(bar,modelClef(clefAt(score,part,measure),sdk));
        key=measure.key ?? key;
        bar.keySignature=key;
        staff.addBar(bar);
        const events=measure.events.filter(event=>event.partId===part.id);
        const count=Math.max(1,...events.map(event=>event.voice));
        for(let number=1;number<=count;number++) {
          const voice=new model.Voice();
          bar.addVoice(voice);
          const rhythm=events.filter(event=>event.voice===number);
          if(!rhythm.length) {
            const rest=new model.Beat();
            rest.duration=model.Duration.Whole;
            rest.isEmpty=true;
            voice.addBeat(rest);
          }
          for(const event of rhythm) {
            const beat=new model.Beat();
            beat.duration=event.value;
            if(event.spacer) {
              const {numerator,denominator}=event.spacer;
              const shape=[1,2,4,8,16,32,64].map(value=>{
                const ratio=duration(numerator*value,denominator);
                return {value,actual:ratio.denominator,normal:ratio.numerator};
              }).filter(item=>item.actual<=16&&item.normal<=16).sort((a,b)=>
                Math.abs(a.actual-a.normal)-Math.abs(b.actual-b.normal))[0];
              if(!shape) throw new Error('This spacer cannot be represented in alphaTab’s score model.');
              beat.duration=shape.value;
              beat.tupletNumerator=shape.actual===shape.normal?-1:shape.actual;
              beat.tupletDenominator=shape.actual===shape.normal?-1:shape.normal;
            }
            beat.dots=event.dots;
            beat.graceType=event.grace?model.GraceType.BeforeBeat:model.GraceType.None;
            if(!event.spacer) {
              beat.tupletNumerator=event.tuplet?.actual ?? -1;
              beat.tupletDenominator=event.tuplet?.normal ?? -1;
            }
            if(event.lyric) beat.lyrics=[event.lyric];
            beat.dynamics=velocities.reduce((best,value,i)=>Math.abs(value-event.velocity)<Math.abs(velocities[best]-event.velocity)?i:best,0);
            beat.showDynamics=Boolean(event.dynamic);
            if(event.chordSymbol) {
              const chord=new model.Chord();
              chord.name=event.chordSymbol;
              chord.showDiagram=false;
              const key=event.id;
              staff.addChord(key,chord);
              beat.chordId=key;
            }
            if(event.guitarPro) {
              Object.assign(beat,copyFields(event.guitarPro,beatEffects));
              for(const point of event.guitarPro.whammy ?? []) beat.addWhammyBarPoint(new model.BendPoint(point.offset,point.value));
            }
            const effects=event.techniques;
            if(effects) {
              if(effects.stroke!=null) {
                beat.rasgueado=effects.stroke==='rasgueado'?sdk.model.Rasgueado.AmiTriplet:0;
                beat.brushType=mappedIndex(effects.stroke,['none','brushUp','brushDown','arpUp','arpDown']);
                beat.brushDuration=beat.brushType>=3?240:beat.brushType?90:0;
              }
              if(effects.attack!=null) {
                beat.slap=effects.attack==='slap';
                beat.pop=effects.attack==='pop';
                beat.tap=effects.attack==='tap';
              }
              if(effects.wah!=null) beat.wahPedal=mappedIndex(effects.wah,['none','open','closed']);
              if(effects.fade!=null) beat.fade=mappedIndex(effects.fade,['none','in','out','swell']);
            }
            const tremolo=effects?.picking!=null ? ({tremolo8:1,tremolo16:2,tremolo32:3})[effects.picking] : event.guitarPro?.tremoloMarks;
            if(tremolo) {
              beat.tremoloPicking=new model.TremoloPickingEffect();
              beat.tremoloPicking.marks=tremolo;
            }
            voice.addBeat(beat);
            for(const head of event.pitches) {
              const note=new model.Note();
              const midi=midiPitch(head);
              if(staff.isPercussion) note.percussionArticulation=head.drum ?? event.drum ?? midi;
              else if(head.string && part.tuning) {
                note.string=part.tuning.length-head.string+1;
                note.fret=head.fret;
              } else {
                note.octave=Math.floor(midi/12);
                note.tone=midi%12;
              }
              note.isTieDestination=tieTargets.has(head.id);
              note.isStaccato=event.articulation==='staccato';
              if(head.guitarPro) {
                Object.assign(note,copyFields(head.guitarPro,noteEffects));
              }
              const edits=head.techniques;
              let bends=head.guitarPro?.bendPoints ?? [];
              if(edits) {
                for(const [key,property] of Object.entries(noteFlags)) if(edits[key]!=null) note[property]=edits[key];
                if(edits.slide!=null) note.slideOutType=mappedIndex(edits.slide,['none','shift','legato','up','down','scrapeDown','scrapeUp']);
                if(edits.vibrato!=null) note.vibrato=mappedIndex(edits.vibrato,['none','slight','wide']);
                if(edits.harmonic!=null) {
                  note.harmonicType=mappedIndex(edits.harmonic,['none','natural','artificial']);
                  if(note.harmonicType) note.harmonicValue=note.harmonicType===1?(head.fret || 12):12;
                }
                if(edits.bend!=null && edits.bend!==(bends.at(-1)?.value ?? 0)/2) bends=edits.bend?
                  [{offset:0,value:0},{offset:44,value:edits.bend*2},{offset:60,value:edits.bend*2}]:[];
              }
              for(const point of bends) note.addBendPoint(new model.BendPoint(point.offset,point.value));
              if(!firstNotes.has(event.id)) {
                firstNotes.set(event.id,note);
                if(event.slurTo) slurs.push([note,event.slurTo]);
              }
              beat.addNote(note);
            }
          }
        }
      }
    }
  }
  for(const [from,id] of slurs) {
    const to=firstNotes.get(id);
    if(to) {from.slurDestination=to;to.slurOrigin=from;to.isSlurDestination=true;}
  }
  output.finish(settings);
  return output;
}

export async function exportGuitarPro(score) {
  const sdk=await alphaTab();
  const settings=new sdk.Settings();
  return new sdk.exporter.Gp7Exporter().export(buildAlphaTabScore(score,sdk,settings),settings);
}

export const guitarPro={
  id:'guitar-pro',extension:'.gp',
  async probe(file) {
    const extension=extensionPattern.exec(file.name);
    if(!extension) return false;
    const prefix=await file.slice(0,32).text();
    return prefix.startsWith('PK')||prefix.startsWith('BCFZ')||prefix.startsWith('BCFS')||/FICHIER GUITAR PRO/i.test(prefix);
  },
  async import(file) {
    return importGuitarPro(new Uint8Array(await file.arrayBuffer()),'.'+extensionPattern.exec(file.name)[1].toLowerCase());
  },
  async export(score) {return new Blob([await exportGuitarPro(score)],{type:'application/octet-stream'});}
};
