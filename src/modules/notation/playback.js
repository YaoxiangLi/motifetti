import {unlock} from '../../core/audio.js';
import {addTime, duration, eventDuration, measureSpan, timeNumber, midiPitch} from '../../music/model/score.js';

export function compileScore(score) {
  let start = 0, writtenTempo = score.bpm;
  const tempos = [];
  const notes = [], cursors = [], starts = [], ends = [], tied = new Map();
  const solo = score.parts.some(part => part.solo);
  const parts = new Map(score.parts.map(part => [part.id, part]));
  const sequence = [];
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
    const offsets = new Map();
    for (const event of measure.events) {
      const part = parts.get(event.partId);
      const key = event.partId + ':' + event.voice;
      const position = offsets.get(key) ?? duration(0,1);
      const next = addTime(position, eventDuration(event));
      offsets.set(key,next);
      const at = start + seconds(position), end = start + seconds(next);
      cursors.push({id:event.id, at, end});
      if (part.mute || (solo && !part.solo)) continue;
      const dynamics = {pp:.45,p:.57,mp:.73,mf:.87,f:1,ff:1.13};
      const velocity = Math.min(1, event.velocity / 127 * (dynamics[event.dynamic] ?? 1) * (event.articulation==='accent'?1.17:1));
      for (const pitch of event.pitches) {
        let note = tied.get(pitch.id);
        if (note && Math.abs(note.end - at) > .000001) note = undefined;
        tied.delete(pitch.id);
        if (note) note.end = end;
        else {
          note = {at, end: event.articulation==='staccato' && !pitch.tie ? at+(end-at)*.55 : end,
            midi: midiPitch(pitch) + part.transpose, gain: part.gain * velocity, pan: part.pan};
          notes.push(note);
        }
        if (pitch.tie) tied.set(pitch.tie, note);
      }
    }
    start += seconds(measureSpan(measure));
    ends[index] ??= start;
    if (sequence[occurrence+1]?.index !== index+1) tied.clear();
  }
  return {notes: notes.sort((a,b) => a.at - b.at), cursors, starts, ends, length: start};
}

export class Transport {
  #generation = 0;
  #nodes = new Set();
  #timer;
  #context;
  #volume = .8;
  #master;
  set volume(value) {
    this.#volume = value;
    if (this.#master) this.#master.gain.setTargetAtTime(value, this.#context.currentTime, .02);
  }
  #origin;
  #offset = 0;
  get position() { return this.running ? Math.min(this.#end, Math.max(this.#offset, this.#context.currentTime - this.#origin)) : this.#offset; }
  #end = 0;
  running = false;

  async play(timeline, offset, end, loop, update, countIn = null) {
    this.stop(offset);
    const generation = this.#generation;
    const context = await unlock();
    if (generation !== this.#generation) return;
    this.#context = context;
    this.#master = context.createGain();
    this.#master.gain.value = this.#volume;
    this.#master.connect(context.destination);
    this.#end = end;
    const notes = timeline.notes.filter(note => note.end > offset && note.at < end);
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
        if (until > at) this.#sound(context, note, at, until);
      }
      update(this.position, true);
      this.#timer = setTimeout(tick, 20);
    };
    tick();
  }

  #sound(context, note, at, end) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const pan = context.createStereoPanner?.();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 440 * 2 ** ((note.midi - 69) / 12);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(note.gain * .11, Math.min(at + .012, end));
    gain.gain.setTargetAtTime(0, end, .018);
    oscillator.connect(gain);
    if (pan) {
      pan.pan.value = note.pan;
      gain.connect(pan).connect(this.#master);
    } else gain.connect(this.#master);
    this.#nodes.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      pan?.disconnect();
      this.#nodes.delete(oscillator);
    };
    oscillator.start(at);
    oscillator.stop(end + .075);
  }

  stop(offset = 0) {
    this.#generation++;
    clearTimeout(this.#timer);
    this.running = false;
    this.#offset = offset;
    for (const oscillator of this.#nodes) oscillator.stop();
    this.#nodes.clear();
    this.#master?.disconnect();
    this.#master = undefined;
  }
}
