import test from 'node:test';
import assert from 'node:assert/strict';
import {assignFingerings, demoTabScore, frettedPitch, makeFrettedPart, retunePart, tuningPresets} from '../src/music/model/fretted.js';
import {midiPitch, validateScore} from '../src/music/model/score.js';
import {compileScore} from '../src/modules/notation/playback.js';
import {nativeScore} from '../src/formats/native/score.js';

test('all supplied string configurations support open and fretted notes', () => {
  for(const [key,{pitches}] of Object.entries(tuningPresets)) {
    const part=makeFrettedPart(key);
    assert.equal(part.tuning.length,pitches.length);
    for(const [index,midi] of pitches.entries()) {
      assert.equal(midiPitch(frettedPitch(part,index+1,0)),midi);
      assert.equal(midiPitch(frettedPitch(part,index+1,12)),midi+12);
    }
  }
});

test('shared project retains chord fingerings and derives sounding notes', async () => {
  const score=demoTabScore();
  const chord=score.measures[1].events[0];
  assert.equal(new Set(chord.pitches.map(head=>head.string)).size,6);
  const copy=await nativeScore.import(nativeScore.export(score));
  assert.deepEqual(copy,score);
  const attacks=compileScore(score).notes.filter(note=>note.at===2.4).map(note=>note.midi);
  assert.deepEqual(attacks,[40,47,52,55,59,64]);
});

test('capo and retuning can preserve fret positions or pitch', () => {
  const score=demoTabScore();
  const part=score.parts[0], first=score.measures[0].events[0].pitches[0];
  retunePart(score,part,tuningPresets.dropD.pitches,2,true);
  assert.equal(first.fret,0);
  assert.equal(midiPitch(first),40);
  retunePart(score,part,tuningPresets.dropD.pitches,0,false);
  assert.equal(first.fret,2);
  assert.equal(midiPitch(first),40);
  const snapshot=structuredClone(score);
  assert.throws(()=>retunePart(score,part,tuningPresets.bass4.pitches,0,true),/available string/);
  assert.deepEqual(score,snapshot);
  validateScore(score);
});

test('fingering finds separate strings for overlapping playable pitches', () => {
  const score=demoTabScore();
  const part=score.parts[0], chord=score.measures[1].events[0];
  for(const head of chord.pitches) {delete head.string;delete head.fret;}
  assignFingerings(chord,part);
  assert.equal(new Set(chord.pitches.map(head=>head.string)).size,6);
  validateScore(score);
});

test('Guitar Pro 7 export reopens meter, string positions, capo, tracks and title', async () => {
  const {exportGuitarPro,importGuitarPro,originalGuitarPro}=await import('../src/formats/guitar-pro.js');
  const score=demoTabScore();
  const guitar=score.parts[0];
  const bass=makeFrettedPart('bass5');
  score.parts.push(bass);
  retunePart(score,guitar,guitar.tuning,2,true);
  const first=score.measures[0].events[0];
  first.pitches[0].guitarPro={bendPoints:[{offset:0,value:0},{offset:60,value:4}]};
  const bytes=await exportGuitarPro(score);
  const copy=await importGuitarPro(bytes);
  assert.equal(copy.metadata.title,score.metadata.title);
  assert.equal(copy.bpm,100);
  assert.equal(copy.parts.length,2);
  assert.equal(copy.parts[0].capo,2);
  assert.deepEqual(copy.parts[1].tuning,tuningPresets.bass5.pitches);
  assert.deepEqual(originalGuitarPro(copy).body,bytes);
  for(const [index,measure] of copy.measures.entries()) {
    const summary=measure=>measure.events.map(event=>[event.value,event.pitches.map(head=>[head.string,head.fret,midiPitch(head)])]);
    assert.deepEqual(summary(measure),summary(score.measures[index]));
  }
  assert.ok(copy.measures[0].events[0].pitches[0].guitarPro.bendPoints.length>=2);
});

test('editable guitar techniques affect the timeline and survive GP7 export', async () => {
  const {noteTechniques,eventTechniques}=await import('../src/music/model/guitar-techniques.js');
  const {exportGuitarPro,importGuitarPro}=await import('../src/formats/guitar-pro.js');
  const score=demoTabScore();
  score.parts[0].guitarSound='drive';
  const note=score.measures[0].events[0].pitches[0];
  note.techniques={palmMute:true,bend:2,vibrato:'wide',harmonic:'artificial'};
  const chord=score.measures[1].events[0];
  chord.techniques={stroke:'brushDown',picking:'tremolo16',fade:'in',wah:'open'};
  validateScore(score);
  const timeline=compileScore(score);
  assert.equal(timeline.notes[0].sound,'drive');
  assert.equal(timeline.notes[0].midi,52);
  assert.equal(timeline.notes[0].end,.288);
  assert.equal(timeline.notes[0].bends.at(-1).value,4);
  const group=timeline.notes.filter(event=>event.at>=2.4&&event.at<3.6);
  assert.ok(group.length>6);
  assert.ok(group[1].at>group[0].at);
  const round=await importGuitarPro(await exportGuitarPro(score));
  const effects=noteTechniques(round.measures[0].events[0].pitches[0]);
  assert.equal(round.parts[0].program,30);
  assert.equal(effects.bend,2);
  assert.equal(effects.palmMute,true);
  assert.equal(effects.harmonic,'artificial');
  const beat=eventTechniques(round.measures[1].events[0]);
  assert.equal(beat.stroke,'brushDown');
  assert.equal(beat.picking,'tremolo16');
  assert.equal(beat.fade,'in');
  assert.equal(beat.wah,'open');
});

test('guitar technique bounds reject invalid bend values', () => {
  const score=demoTabScore();
  score.measures[0].events[0].pitches[0].techniques={bend:7};
  assert.throws(()=>validateScore(score),/bend/);
});
