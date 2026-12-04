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
