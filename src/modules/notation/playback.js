import {loadInstruments,instrumentVoice} from '../midi/instruments.js';
import {scheduleRegion} from '../midi/audio-regions.js';
import {noteTechniques,eventTechniques} from '../../music/model/guitar-techniques.js';
import {guitarPatch,harmonicPitch} from './guitar-voice.js';
import {unlock} from '../../core/audio.js';
import {loadGuitarSamples,sampledGuitar} from './guitar-samples.js';
import {addTime, duration, eventDuration, measureSpan, timeNumber, midiPitch} from '../../music/model/score.js';

export function compileScore(score) {
  let start = 0, writtenTempo = score.bpm;
  const tempos = [];
  const notes = [], cursors = [], starts = [], ends = [], clicks = [], tied = new Map();
  const solo = score.parts.some(part => part.solo);
  const parts = new Map(score.parts.map(part => [part.id, part]));
  const sequence = [], occurrences = [];
  const dynamicsByVoice = new Map();
  const strings = new Map();
  let repeatStart = 0;
  for (const [index, measure] of score.measures.entries()) {
    if (measure.repeatStart) repeatStart = index;
    writtenTempo = measure.tempo ?? writtenTempo;
    tempos.push(writtenTempo);
    sequence.push({measure,index});
    for (let pass=1; pass < (measure.repeatEnd ?? 1); pass++) {
      for (let i=repeatStart; i<=index; i++) {
        const repeated=score.measures[i];
        if (repeated.ending !== 1) sequence.push({measure:repeated,index:i});
      }
    }
    if (measure.repeatEnd) repeatStart = index+1;
  }
  for (const [occurrence, {measure,index}] of sequence.entries()) {
    const seconds = position => timeNumber(position) * 240 / tempos[index];
    starts[index] ??= start;
    occurrences.push({id:measure.id,at:start});
    const offsets = new Map();
    const graceByVoice = new Map();
    for (const event of measure.events) {
      const part = parts.get(event.partId);
      const key = event.partId + ':' + event.voice;
      const position = offsets.get(key) ?? duration(0,1);
      const next = addTime(position, eventDuration(event));
      offsets.set(key,next);
      const onset = start + seconds(position);
      const graceCount = graceByVoice.get(key) ?? 0;
      const at = onset + Math.min(.09, graceCount*.03);
      const end = event.grace ? at+.03 : start + seconds(next);
      graceByVoice.set(key,event.grace?graceCount+1:0);
      cursors.push({id:event.id, at, end});
      if (part.mute || (solo && !part.solo)) continue;
      const dynamics = {pp:.45,p:.57,mp:.73,mf:.87,f:1,ff:1.13};
      if (event.dynamic) dynamicsByVoice.set(key,dynamics[event.dynamic]);
      const swell = event.hairpin === 'crescendo' ? 1.35 : event.hairpin === 'diminuendo' ? .62 : 1;
      const velocity = Math.min(1, event.velocity / 127 * (dynamicsByVoice.get(key) ?? 1) * (event.articulation==='accent'?1.17:1));
      const eventFX=eventTechniques(event);
      const stroke=eventFX.stroke ?? 'none';
      const pitches=stroke==='none'?event.pitches:[...event.pitches].sort((left,right)=>
        ((left.string ?? 0)-(right.string ?? 0))*(stroke.endsWith('Up')?1:-1));
      for (const [stringIndex,pitch] of pitches.entries()) {
        const noteFX=noteTechniques(pitch);
        const stringKey=pitch.string?key+':'+pitch.string:null;
        const previous=stringKey?strings.get(stringKey):null;
        if (end <= at) continue;
        let note = tied.get(pitch.id);
        if (note && Math.abs(note.end - at) > .000001) note = undefined;
        tied.delete(pitch.id);
        if (note) note.end = end;
        else {
          const palmMute=noteFX.palmMute ?? Boolean(event.guitarPro?.isPalmMute);
          const delay=stroke==='none'?0:stringIndex*Math.min((end-at)/Math.max(1,pitches.length+1),stroke.startsWith('arp') ? .085 : .025);
          const gate = (event.gate ?? 100)/100 * (palmMute ? .48 : 1) * (noteFX.dead ? .18 : 1) * (event.articulation==='staccato' ? .55 : event.articulation==='fermata' ? 1.5 : 1);
          const groupGain = score.mix?.groupGain?.[part.group] ?? 1;
          const attack=pitch.tie?at:Math.max(0,at+delay+(event.offsetMs ?? 0)/1000);
          const midi=harmonicPitch(midiPitch(pitch)+part.transpose,pitch.fret,noteFX.harmonic);
          const pluck=part.fretted || pitch.string!=null;
          const sound=part.guitarSound ?? (part.clef==='bass'?'bass':part.program>=29 && part.program<=31?'drive':
            part.program>=26 && part.program<=28?'clean':part.program===24?'nylon':'acoustic');
          const bends=pitch.techniques?.bend==null?pitch.guitarPro?.bendPoints:
            pitch.techniques.bend?[{offset:0,value:0},{offset:44,value:pitch.techniques.bend*2},{offset:60,value:pitch.techniques.bend*2}]:[];
          const connected=eventFX.attack==='tap' || (previous && Math.abs(previous.originalEnd-at)<.08 && (previous.legato || previous.slide==='legato'));
          note = {at:attack, end:attack+Math.max(.01,end-at-delay)*(pitch.tie?1:gate), midi,
            originalEnd:end,legato:noteFX.legato,slide:noteFX.slide,letRing:noteFX.letRing,
            vibrato:noteFX.vibrato,dead:noteFX.dead,palmMute,fade:eventFX.fade,connected,sound,attackType:eventFX.attack,wah:eventFX.wah,
            gain:part.gain*groupGain*velocity*(noteFX.ghost ? .55 : 1), pan:part.pan,
            effect:part.effect, drum:pitch.drum ?? event.drum, swell,
            bends,program:part.program,pluck};
          if(previous?.letRing) previous.end=Math.min(attack,Math.max(previous.end,previous.originalEnd));
          if(previous?.slide==='shift' || previous?.slide==='legato') {
            previous.slideTarget=midi;
          }
          if(note.letRing && !palmMute && !noteFX.dead) note.end=Math.max(note.end,end+Math.min(1.6,(end-at)*1.3));
          if(stringKey) strings.set(stringKey,note);
          const pulse=stroke==='rasgueado'?8:({tremolo8:2,tremolo16:4,tremolo32:8})[eventFX.picking];
          if(pulse && !pitch.tie) {
            const interval=60/tempos[index]/pulse;
            for(let hit=attack;hit<note.end-.001;hit+=interval) {
              notes.push({...note,at:hit,end:Math.min(note.end,hit+interval*.9)});
            }
            continue;
          }
          if(event.ornament==='trill' && !pitch.tie && !event.drum) {
            const count = Math.max(2,Math.min(8,Math.floor((note.end-at)/.075)));
            for(let i=0;i<count;i++) notes.push({...note,at:at+(note.end-at)*i/count,
              end:at+(note.end-at)*(i+1)/count,midi:note.midi+(i%2?2:0)});
            continue;
          }
          notes.push(note);
        }
        if (pitch.tie) tied.set(pitch.tie, note);
      }
    }
    const span = timeNumber(measureSpan(measure));
    for(let beat=0;beat/measure.unit<span;beat++) clicks.push({
      at:start+seconds(duration(beat,measure.unit)),accent:beat===0
    });
    start += seconds(measureSpan(measure));
    ends[index] ??= start;
    if (sequence[occurrence+1]?.index !== index+1) {
      tied.clear();
      strings.clear();
      dynamicsByVoice.clear();
    }
  }
  return {notes: notes.sort((a,b) => a.at - b.at), cursors, starts, ends, clicks, length: start, occurrences};
}

export class Transport {
  #generation = 0;
  #nodes = new Set();
  #timer;
  #context;
  #volume = .8;
  #master;
  #routes;
  #samples;
  #instruments;
  #sampledGuitars;
  constructor({sampledGuitars=false}={}) {this.#sampledGuitars=sampledGuitars;}
  set volume(value) {
    this.#volume = value;
    if (this.#master) this.#master.gain.setTargetAtTime(value, this.#context.currentTime, .02);
  }
  #origin;
  get scheduledStart() {return this.#origin+this.#offset;}
  #offset = 0;
  get position() { return this.running ? Math.min(this.#end, Math.max(this.#offset, this.#context.currentTime - this.#origin)) : this.#offset; }
  #end = 0;
  running = false;

  async play(timeline, offset, end, loop, update, countIn = null, metronome = false) {
    this.stop(offset);
    const generation = this.#generation;
    const context = await unlock();
    if (generation !== this.#generation) return;
    this.#instruments=timeline.instrumentBank?await loadInstruments():null;
    const samples=this.#sampledGuitars?await loadGuitarSamples(context,timeline.notes):null;
    if (generation !== this.#generation) return;
    this.#samples=samples;
    this.#setup(context);
    this.#end = end;
    const notes = timeline.notes.filter(note => note.end > offset && note.at < end);
    for(const region of timeline.audio??[]) if(region.end>offset&&region.at<end) notes.push(region);
    if(timeline.audio?.length) notes.sort((a,b)=>a.at-b.at);
    if(metronome) {
      for(const {at,accent} of timeline.clicks) if(at>=offset && at<end) {
        notes.push({at,end:at+.032,midi:accent?94:86,pan:0,gain:.38});
      }
      notes.sort((a,b)=>a.at-b.at);
    }
    let index = 0;
    const preRoll = countIn ? countIn.beats * countIn.interval : 0;
    const lead = context.currentTime + .05;
    this.#origin = lead + preRoll - offset;
    if (countIn) {
      for(let beat=0;beat<countIn.beats;beat++) {
        const at=lead+beat*countIn.interval;
        this.#sound(context,{midi:beat===0?96:89,pan:0,gain:.55},at,at+.035);
      }
    }
    this.running = true;
    const tick = () => {
      if (context.state !== 'running') {
        this.stop(this.position);
        update(this.position, false);
        return;
      }
      const now = context.currentTime;
      if (now >= this.#origin + end) {
        if (!loop) {
          this.stop(end);
          update(end, false);
          return;
        }
        this.#origin += Math.max(1, Math.floor((now - this.#origin - offset) / (end - offset))) * (end - offset);
        index = 0;
      }
      while (index < notes.length && this.#origin + Math.max(offset, notes[index].at) < now + .1) {
        const note = notes[index++];
        const at = Math.max(now, this.#origin + Math.max(offset, note.at));
        const until = this.#origin + Math.min(end, note.end);
        if(until<=at) continue;
        if(note.buffer) {
          const node=scheduleRegion(context,note,this.#master,at,until,Math.max(0,at-this.#origin-note.at));
          this.#nodes.add(node);
          node.addEventListener('ended',()=>this.#nodes.delete(node),{once:true});
        } else this.#sound(context,note,at,until);
      }
      update(this.position, true);
      this.#timer = setTimeout(tick, 20);
    };
    tick();
  }

  #setup(context) {
    this.#context = context;
    this.#master = context.createGain();
    this.#master.gain.value = this.#volume;
    const limiter=context.createDynamicsCompressor();
    this.#master.connect(limiter).connect(context.destination);
    const echo=context.createDelay(.4);
    echo.delayTime.value=.16;
    const wet=context.createGain();
    wet.gain.value=.28;
    echo.connect(wet).connect(this.#master);
    const warm=context.createBiquadFilter();
    warm.type='lowpass';
    warm.frequency.value=750;
    warm.connect(this.#master);
    this.#routes={echo,warm,wet,limiter};
  }

  async render(timeline,end) {
    const frames=Math.ceil((end+.25)*44100);
    if(frames>44100*60*30) throw new Error('WAV mixdown supports projects up to 30 minutes.');
    const context=new OfflineAudioContext(2,frames,44100);
    this.#instruments=timeline.instrumentBank?await loadInstruments():null;
    this.#setup(context);
    for(const region of timeline.audio??[]) scheduleRegion(context,region,this.#master,region.at,region.end,0);
    // Keep future instrument nodes out of the graph until their section renders.
    const notes=[...timeline.notes].sort((a,b)=>a.at-b.at);
    const batch=context.suspend && context.resume ? 4 : Infinity;
    let index=0;
    let rendering;
    for(let boundary=batch; ;boundary+=batch) {
      while(index<notes.length && notes[index].at<boundary+.1) {
        const note=notes[index++];
        this.#sound(context,note,note.at,note.end);
      }
      const pause=index<notes.length && boundary<end ? context.suspend(boundary) : null;
      if(!rendering) rendering=context.startRendering();
      else await context.resume();
      if(!pause) return rendering;
      await pause;
    }
  }

  #sound(context, note, at, end) {
    if(this.#instruments&&note.program!=null) {
      for(const source of instrumentVoice(context,this.#instruments,note,this.#master,at,end)) {
        this.#nodes.add(source);source.addEventListener('ended',()=>this.#nodes.delete(source),{once:true});
      }
      return;
    }
    const sample=sampledGuitar(context,this.#samples,note);
    const oscillator=sample?.source??context.createOscillator();
    const gain = context.createGain();
    const pan = context.createStereoPanner?.();
    const patch=note.pluck && !note.drum ? guitarPatch(context,note.sound) : null;
    const filter=patch?context.createBiquadFilter():null;
    const scrape=note.slide?.startsWith('scrape');
    const pitchControl=sample?oscillator.playbackRate:oscillator.frequency;
    if(!sample) {
      oscillator.type = note.drum === 36 ? 'sine' : note.drum ? 'square' :
        note.program>=29 && note.program<=31?'sawtooth':'triangle';
      pitchControl.value=note.drum===36?125:note.drum?350+note.drum*32:440*2**((note.midi-69)/12);
      if(scrape) oscillator.type='sawtooth';
      else if(patch&&!note.dead) oscillator.setPeriodicWave(patch.wave);
    }
    if(filter) {
      filter.type='lowpass';
      filter.frequency.value=note.dead?850:note.palmMute?1400:sample?11000:patch.lowpass;
      if(['open','closed'].includes(note.wah)) {
        filter.type='bandpass';
        filter.Q.value=2.3;
        filter.frequency.value=note.wah==='open'?1750:650;
      } else if(['slap','pop'].includes(note.attackType)) {
        filter.frequency.setValueAtTime(7000,at);
        filter.frequency.exponentialRampToValueAtTime(patch.lowpass,Math.min(end,at+.045));
      }
    }
    if(note.drum) {
      end=Math.min(end,at+(note.drum===36?.15:.065));
      oscillator.frequency.exponentialRampToValueAtTime(oscillator.frequency.value*.36,end);
    }
    if(!note.drum && (note.bends?.length || note.slideTarget || ['up','down','scrapeUp','scrapeDown'].includes(note.slide))) {
      const frequency=pitchControl.value;
      pitchControl.setValueAtTime(frequency,at);
      for(const point of note.bends ?? []) {
        const ratio=Math.max(0,Math.min(1,point.offset/60));
        const target=frequency*2**(Math.max(-48,Math.min(48,point.value))/24);
        pitchControl.linearRampToValueAtTime(target,at+(end-at)*ratio);
      }
      if(!note.bends?.length) {
        const slide=note.slideTarget ?? note.midi+((note.slide==='up'||note.slide==='scrapeUp')?5:-5);
        pitchControl.setValueAtTime(frequency,at+(end-at)*.62);
        pitchControl.exponentialRampToValueAtTime(frequency*2**((slide-note.midi)/12),end);
      }
    }
    const lfo=note.vibrato && note.vibrato!=='none'?context.createOscillator():null;
    const depth=lfo?context.createGain():null;
    if(lfo) {
      lfo.frequency.value=5.1;
      depth.gain.setValueAtTime(0,at);
      depth.gain.linearRampToValueAtTime(note.vibrato==='wide'?45:19,Math.min(end,at+.07));
      lfo.connect(depth).connect(oscillator.detune);
      lfo.start(at);
      lfo.stop(end);
    }
    const peak=note.gain*(sample ? .24 : .11)*(note.connected ? .72 : 1);
    const attackRatio=note.fade==='in' ? .8 : note.fade==='swell' ? .45 : null;
    const attackEnd=Math.min(at+(attackRatio?(end-at)*attackRatio:note.connected ? .025 : sample ? .0015 : note.pluck ? .004 : .012),end);
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(peak,attackEnd);
    if(note.pluck && attackEnd<end&&(!sample||note.fade==='out'||note.fade==='swell')) {
      const sustain=Math.max(.00001,peak*(note.fade==='out'||note.fade==='swell' ? .015:patch?.sustain ?? .28)*(note.swell ?? 1));
      gain.gain.exponentialRampToValueAtTime(sustain,end);
    } else if(note.swell && note.swell!==1) gain.gain.linearRampToValueAtTime(peak*note.swell,end);
    gain.gain.setTargetAtTime(0,end,sample ? .036 : .018);
    if(filter) oscillator.connect(filter).connect(gain);
    else oscillator.connect(gain);
    const route = this.#routes[note.effect];
    if (pan) {
      pan.pan.value = note.pan;
      gain.connect(pan).connect(route === this.#routes.warm ? route : this.#master);
      if(route === this.#routes.echo) pan.connect(route);
    } else {
      gain.connect(route === this.#routes.warm ? route : this.#master);
      if(route === this.#routes.echo) gain.connect(route);
    }
    const release=patch?.release ?? .075;
    if(lfo) this.#nodes.add(lfo);
    this.#nodes.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      pan?.disconnect();
      filter?.disconnect();
      lfo?.disconnect();
      depth?.disconnect();
      if(lfo) this.#nodes.delete(lfo);
      this.#nodes.delete(oscillator);
    };
    if(sample) oscillator.start(at,sample.offset,sample.duration);
    else oscillator.start(at);
    oscillator.stop(end + release);
  }

  stop(offset = 0) {
    this.#generation++;
    clearTimeout(this.#timer);
    this.running = false;
    this.#offset = offset;
    for (const oscillator of this.#nodes) oscillator.stop();
    this.#nodes.clear();
    this.#master?.disconnect();
    if(this.#routes) for(const node of Object.values(this.#routes)) node.disconnect();
    this.#routes=undefined;
    this.#master = undefined;
  }
}
