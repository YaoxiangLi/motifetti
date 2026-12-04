import {guitarFlags,guitarSounds,validateTechniques} from './guitar-techniques.js';
import {clefs} from './clefs.js';
import {fretFor, mixerGroups, percussion} from './instruments.js';

// Durations are fractions of a whole note. Pitch spelling belongs to each note.
export function duration(numerator, denominator) {
  if (!Number.isSafeInteger(numerator) || numerator < 0 || !Number.isSafeInteger(denominator) || denominator < 1) {
    throw new RangeError('A duration requires a nonnegative integer and a positive denominator.');
  }
  let a = numerator,
    b = denominator;
  while (b) [a, b] = [b, a % b];
  return {
    numerator: numerator / a,
    denominator: denominator / a
  };
}
export function newScore(title = '') {
  return {
    schemaVersion: 1,
    metadata: {
      title,
      composers: []
    },
    parts: [],
    tempoChanges: [],
    layout: {},
    sourceExtensions: {}
  };
}

export const pitchSteps = 'CDEFGAB';
export const noteValues = [1, 2, 4, 8, 16, 32, 64];

export function addTime(a, b) {
  return duration(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);
}

export function compareTime(a, b) {
  const left = a.numerator * b.denominator;
  const right = b.numerator * a.denominator;
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right)) throw new RangeError('Score time exceeds the supported precision.');
  return Math.sign(left - right);
}

export const timeNumber = value => value.numerator / value.denominator;

export function eventDuration({value, dots, grace, tuplet = null, spacer}) {
  if (spacer) return duration(spacer.numerator,spacer.denominator);
  if (grace) return duration(0,1);
  const scale = 2 ** dots;
  return duration((2 * scale - 1) * (tuplet?.normal ?? 1), scale * value * (tuplet?.actual ?? 1));
}

export const pitchLabel = ({step, alter, octave}) => step + ({'-2':'𝄫','-1':'♭',0:'',1:'♯',2:'𝄪'}[alter]) + octave;
export const midiPitch = ({step, alter, octave}) => 12 * (octave + 1) + [0, 2, 4, 5, 7, 9, 11][pitchSteps.indexOf(step)] + alter;
export const staffPitch = ({step, octave}) => octave * 7 + pitchSteps.indexOf(step);
export const pitchAt = position => ({step: pitchSteps[(position % 7 + 7) % 7], alter: 0, octave: Math.floor(position / 7)});

export function makeMeasure(beats = 4, unit = 4) {
  return {id: crypto.randomUUID(), beats, unit, pickup: null, events: []};
}

export function makePart(name = 'Piano', clef = 'treble') {
  return {id: crypto.randomUUID(), name, clef, transpose: 0, gain: .7, pan: 0, mute: false, solo: false};
}

export function editableScore(title = 'Untitled score') {
  return {...newScore(title), schemaVersion: 2, parts: [makePart()], measures: [makeMeasure()], bpm: 96, key: 0};
}

export const measureSpan = measure => measure.pickup ?? duration(measure.beats, measure.unit);
export const voiceEvents = (measure, partId, voice) => measure.events.filter(event => event.partId === partId && event.voice === voice);

export function eventAt(measure, event) {
  let offset = duration(0, 1);
  for (const entry of voiceEvents(measure, event.partId, event.voice)) {
    if (entry.id === event.id) break;
    offset = addTime(offset, eventDuration(entry));
  }
  return offset;
}

export function nextEvent(score, measure, event) {
  const events = voiceEvents(measure, event.partId, event.voice);
  const next = events[events.indexOf(event) + 1];
  if (next) return next;
  if (compareTime(addTime(eventAt(measure, event), eventDuration(event)), measureSpan(measure))) return undefined;
  const following = score.measures[score.measures.indexOf(measure) + 1];
  return following && voiceEvents(following, event.partId, event.voice)[0];
}

function slurTargets(score) {
  const events=score.measures.flatMap(measure=>measure.events);
  const positions=new Map(events.map((e,i)=>[e.id,{event:e,index:i}]));
  return event=>{
    const to=positions.get(event.slurTo);
    return to&&to.index>positions.get(event.id).index&&event.pitches.length&&to.event.pitches.length&&
      to.event.partId===event.partId&&to.event.voice===event.voice;
  };
}

export function cleanTies(score) {
  const validSlur=slurTargets(score);
  for (const measure of score.measures) for (const event of measure.events) {
    if (!event.slurTo && !event.pitches.some(pitch => pitch.tie)) continue;
    const next = nextEvent(score, measure, event);
    if (event.slurTo && !validSlur(event)) delete event.slurTo;
    for (const pitch of event.pitches) {
      if (!next?.pitches.some(target => target.id === pitch.tie && pitchLabel(target) === pitchLabel(pitch))) delete pitch.tie;
    }
  }
}

export function validateScore(score) {
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const ids = new Set();
  function unique(id) {
    check(typeof id === 'string' && !!id && !ids.has(id), 'Score identities must be unique.');
    ids.add(id);
  }
  check(score?.schemaVersion === 2 && typeof score.metadata?.title === 'string', 'Unsupported score format.');
  check(integer(score.bpm, 20, 300) && integer(score.key, -7, 7), 'Invalid tempo or key.');
  check(Array.isArray(score.parts) && score.parts.length && Array.isArray(score.measures) && score.measures.length, 'A score needs parts and measures.');
  for (const part of score.parts) {
    unique(part.id);
    if(part.guitarSound!=null) check(Object.hasOwn(guitarSounds,part.guitarSound),'Invalid guitar sound.');
    if (part.group != null) check(mixerGroups.includes(part.group), 'Invalid mixer group.');
    if (part.effect != null) check(['dry','echo','warm'].includes(part.effect), 'Invalid effect route.');
    if (part.capo != null) check(integer(part.capo,0,12), 'Invalid capo.');
    if (part.tuning != null) check(Array.isArray(part.tuning) && part.tuning.length >= 4 &&
      part.tuning.length <= 12 && part.tuning.every(midi=>integer(midi,0,127)), 'Invalid string tuning.');
    check(typeof part.name === 'string' && Object.hasOwn(clefs,part.clef) &&
      integer(part.transpose, -48, 48) && part.gain >= 0 && part.gain <= 1 && part.pan >= -1 && part.pan <= 1, 'Invalid part settings.');
  }
  if (score.layout?.staffSpacing != null) check(integer(score.layout.staffSpacing,116,240), 'Invalid staff spacing.');
  if (score.layout?.margin != null) check(integer(score.layout.margin,8,35), 'Invalid print margin.');
  if (score.layout?.paper != null) check(['A4','Letter'].includes(score.layout.paper), 'Invalid print paper.');
  for (const gain of Object.values(score.mix?.groupGain ?? {})) check(typeof gain==='number' && gain>=0 && gain<=1, 'Invalid group level.');
  const validSlur=slurTargets(score);
  const parts = new Map(score.parts.map(part => [part.id,part]));
  for (const measure of score.measures) {
    unique(measure.id);
    check(integer(measure.beats, 1, 32) && noteValues.includes(measure.unit), 'Invalid time signature.');
    if (measure.tempo != null) check(integer(measure.tempo, 20, 300), 'Invalid measure tempo.');
    if (measure.ending != null) check([1, 2].includes(measure.ending), 'Invalid repeat ending.');
    if (measure.repeatEnd != null) check(integer(measure.repeatEnd, 2, 8), 'Invalid repeat count.');
    if (measure.key != null) check(integer(measure.key,-7,7), 'Invalid measure key.');
    if (measure.barline != null) check(['single','double','final'].includes(measure.barline), 'Invalid barline.');
    for(const [partId,clef] of Object.entries(measure.clefs ?? {})) {
      check(parts.has(partId)&&Object.hasOwn(clefs,clef),'Invalid measure clef.');
    }
    const capacity = duration(measure.beats, measure.unit);
    if (measure.pickup) {
      const span = duration(measure.pickup.numerator, measure.pickup.denominator);
      check(span.numerator > 0 && compareTime(span, capacity) <= 0, 'Invalid pickup length.');
    }
    const offsets = new Map();
    for (const event of measure.events) {
      unique(event.id);
      validateTechniques(event,['picking','stroke','fade','attack','wah']);
      check(parts.has(event.partId) && integer(event.voice, 1, 8) && noteValues.includes(event.value) &&
        integer(event.dots, 0, 2) && integer(event.velocity, 1, 127), 'Invalid score event.');
      if (event.offsetMs != null) check(integer(event.offsetMs,-250,250), 'Invalid playback offset.');
      if (event.gate != null) check(integer(event.gate,20,200), 'Invalid playback gate.');
      if(event.spacer) {
        const span=duration(event.spacer.numerator,event.spacer.denominator);
        check(span.numerator>0&&!event.pitches.length&&!event.grace&&!event.tuplet,'Invalid score spacer.');
      }
      if (event.grace) check(event.value >= 8 && event.pitches.length > 0, 'Grace notes require a pitched eighth note or shorter.');
      if (event.drum != null) check(percussion.has(event.drum), 'Unknown percussion sound.');
      if (event.tuplet) check(integer(event.tuplet.actual, 2, 16) && integer(event.tuplet.normal, 1, 16), 'Invalid tuplet ratio.');
      const key = event.partId + ':' + event.voice;
      const end = addTime(offsets.get(key) ?? duration(0, 1), eventDuration(event));
      check(compareTime(end, measureSpan(measure)) <= 0, 'These notes exceed the measure length.');
      offsets.set(key, end);
      const next = (event.slurTo || event.pitches.some(pitch => pitch.tie)) && nextEvent(score, measure, event);
      if (event.slurTo) check(validSlur(event), 'A slur must end on a later sounded event in the same voice.');
      for (const pitch of event.pitches) {
        unique(pitch.id);
        validateTechniques(pitch,['slide','vibrato','harmonic'],Object.keys(guitarFlags));
        check(typeof pitch.step === 'string' && pitch.step.length === 1 && pitchSteps.includes(pitch.step) &&
          integer(pitch.octave, 0, 9) && integer(pitch.alter, -2, 2), 'Invalid pitch.');
        if (pitch.string != null) {
          const part = parts.get(event.partId);
          check(pitch.fret === fretFor(midiPitch(pitch),pitch.string,part.tuning,part.capo), 'The tablature position does not match the written pitch.');
        }
        if (pitch.tie) check(next?.pitches.some(target => target.id === pitch.tie && pitchLabel(target) === pitchLabel(pitch)), 'A tie must connect adjacent notes of the same pitch.');
      }
    }
  }
  return score;
}

export function demoScore() {
  const score = editableScore('First light');
  const pitch = (step, octave) => ({id: crypto.randomUUID(), step, octave, alter: 0});
  const event = (value, dots, ...pitches) => ({id: crypto.randomUUID(), partId: score.parts[0].id, voice: 1, value, dots, pitches, velocity: 90});
  const pickup = score.measures[0];
  pickup.pickup = duration(1, 4);
  pickup.events.push(event(4, 0, pitch('G', 4)));
  const middle = makeMeasure();
  const last = makeMeasure();
  const start = pitch('E', 5), end = pitch('E', 5);
  start.tie = end.id;
  middle.events.push(event(4, 1, pitch('C', 5)), event(8, 0, pitch('D', 5)), event(2, 0, start));
  last.events.push(event(4, 0, end), event(4, 0), event(2, 0, pitch('C', 4), pitch('E', 4), pitch('G', 4)));
  score.measures.push(middle, last);
  return validateScore(score);
}
