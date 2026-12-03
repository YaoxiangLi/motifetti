import test from 'node:test';
import assert from 'node:assert/strict';
import {demoScore, validateScore, cleanTies, duration, eventDuration, addTime, makeMeasure, makePart, editableScore} from '../src/music/model/score.js';
import {compileScore} from '../src/modules/notation/playback.js';
import {readNativeScore} from '../src/formats/native/score.js';

test('acceptance score reopens with exact spelling, rhythms, and pitch identities', () => {
  const score = demoScore();
  assert.deepEqual(readNativeScore(JSON.stringify({format:'motifetti-score',score})),score);
  assert.deepEqual(eventDuration(score.measures[1].events[0]),duration(3,8));
  assert.deepEqual(eventDuration({value:8,dots:0,tuplet:{actual:3,normal:2}}),duration(1,12));
  assert.deepEqual(addTime(duration(1,12),duration(1,24)),duration(1,8));
});

test('pickup, tie and final chord compile at the expected times', () => {
  const score = demoScore();
  const timeline = compileScore(score);
  assert.equal(timeline.length,5.625);
  assert.deepEqual(timeline.starts,[0,.625,3.125]);
  const tied = timeline.notes.filter(note=>note.midi===76);
  assert.equal(tied.length,1);
  assert.equal(tied[0].at,1.875);
  assert.equal(tied[0].end,3.75);
  assert.deepEqual(timeline.notes.slice(-3).map(note=>[note.at,note.midi]),[[4.375,60],[4.375,64],[4.375,67]]);
  assert.equal(timeline.cursors.filter(event=>event.at===3.125).length,1);
  score.parts[0].mute=true;
  assert.equal(compileScore(score).notes.length,0);
});

test('structural edits do not keep dangling ties and overfull voices are rejected', () => {
  const score=demoScore();
  const source=score.measures[1].events.at(-1).pitches[0];
  score.measures.splice(2,0,makeMeasure());
  assert.throws(()=>validateScore(score),/tie/);
  cleanTies(score);
  assert.equal(source.tie,undefined);
  validateScore(score);
  score.measures[0].events[0].value=1;
  assert.throws(()=>validateScore(score),/measure length/);
});

test('repeat passes replay with their tempo changes and preserve the written loop span', () => {
  const score = demoScore();
  score.measures[1].tempo = 120;
  score.measures[1].repeatStart = true;
  score.measures[2].repeatEnd = 2;
  validateScore(score);
  const result = compileScore(score);
  assert.deepEqual(result.starts,[0,.625,2.625]);
  assert.deepEqual(result.ends,[.625,2.625,4.625]);
  assert.equal(result.length,8.625);
  assert.equal(result.notes.filter(note=>note.midi===76).length,2);
});

test('repeat restores the tempo written at its first measure', () => {
  const score = demoScore();
  score.measures[1].repeatStart = true;
  score.measures[2].tempo = 120;
  score.measures[2].repeatEnd = 2;
  assert.equal(compileScore(score).length, 9.625);
});


test('a 128-part fixture preserves eight independent voices per part', () => {
  const score = editableScore();
  score.parts = Array.from({length:128}, (_, index) => makePart('Part ' + (index+1)));
  score.measures = Array.from({length:8}, () => makeMeasure());
  for (const measure of score.measures) for (const part of score.parts) {
    for (let voice=1; voice<=8; voice++) measure.events.push({
      id:crypto.randomUUID(),partId:part.id,voice,value:1,dots:0,velocity:90,
      pitches:[{id:crypto.randomUUID(),step:'C',alter:0,octave:4}]
    });
  }
  validateScore(score);
  const timeline = compileScore(score);
  assert.equal(timeline.notes.length,8192);
  assert.equal(timeline.length,20);
  assert.equal(timeline.notes[1024].at,2.5);
});

test('a marked first ending sounds on the initial pass and the second ending follows the repeat', () => {
  const score = demoScore();
  score.measures[1].repeatStart = true;
  score.measures[2].ending = 1;
  score.measures[2].repeatEnd = 2;
  const second = makeMeasure();
  second.ending = 2;
  score.measures.push(second);
  validateScore(score);
  const compiled = compileScore(score);
  assert.equal(compiled.length, 10.625);
  assert.equal(compiled.notes.filter(note=>note.midi===60).length,1);
  assert.equal(compiled.starts[3],8.125);
});
