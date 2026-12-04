import assert from 'node:assert/strict';
import {test} from 'node:test';
import {demoScore, duration, eventDuration, pitchLabel} from '../src/music/model/score.js';
import {compileScore} from '../src/modules/notation/playback.js';
import {openScoreFile,originalScoreFile} from '../src/formats/interchange.js';
import {lilyPondSource,parseLilyPond} from '../src/formats/lilypond/index.js';

const example=String.raw`
\version "2.24.0"
\header { title = "Through the glass" composer = "Motifetti" }
upper = \relative c' {
  \time 3/4 \tempo 4 = 112 \key a \minor
  \repeat volta 2 { a4( b) c | <a c e>2~ <a c e>4 | }
}
lower = \fixed c { \clef bass \repeat volta 2 { a,2 e4 | a,2 r4 | } }
\score {
  << \new Staff = "Upper" \upper \new Staff = "Lower" \lower >>
  \layout { }
}
`;

test('imports named LilyPond parts, relative/fixed pitches, meter, repeat, ties and playable notes',async()=>{
  const file=new File([example],'piece.ly');
  const score=await openScoreFile(file);
  assert.equal(score.metadata.title,'Through the glass');
  assert.deepEqual(score.metadata.composers,['Motifetti']);
  assert.deepEqual(score.parts.map(part=>[part.name,part.clef]),[['Upper','treble'],['Lower','bass']]);
  assert.equal(score.bpm,112);
  assert.equal(score.measures[0].beats,3);
  assert.equal(score.measures[0].lilyMinor,true);
  assert.equal(score.measures[1].repeatEnd,2);
  const notes=score.measures[0].events;
  assert.deepEqual(notes.filter(n=>n.pitches.length).map(n=>pitchLabel(n.pitches[0])),['A3','B3','C4','A2','E3']);
  assert.equal(notes[0].slurTo,notes[1].id);
  assert.equal(score.measures[1].events[0].pitches[0].tie,score.measures[1].events[1].pitches[0].id);
  const timeline=compileScore(score);
  assert.ok(timeline.notes.length>=12);
  assert.equal(timeline.length,12*60/112);
  assert.deepEqual(originalScoreFile(score),{extension:'.ly',body:example});
  assert.equal(lilyPondSource(score),example);
});

test('generated LilyPond round-trips notes, pickup, meter, pitch spelling, ties and staff voices',()=>{
  const first=demoScore();
  const extra=structuredClone(first.measures[0].events[0]);
  Object.assign(extra,{id:crypto.randomUUID(),voice:2});
  Object.assign(extra.pitches[0],{id:crypto.randomUUID(),step:'E',alter:-1});
  first.measures[0].events.push(extra);
  const text=lilyPondSource(first);
  assert.match(text,/\\new Voice/);
  const second=parseLilyPond(text);
  const comparable=score=>score.measures.map(m=>m.events.filter(e=>e.pitches.length).map(e=>
    [e.voice,e.pitches.map(p=>[pitchLabel(p),Boolean(p.tie)]),eventDuration(e)]));
  assert.deepEqual(comparable(second),comparable(first));
  assert.deepEqual(second.measures[0].pickup,duration(1,4));
});

test('retains exact tuplet gaps, dotted durations, English accidentals and dynamics',()=>{
  const score=parseLilyPond(String.raw`\language "english"
\score { \new Staff { \tuplet 3/2 { cs'8\p ef'8 g'8 } s1*3/4 | r2. bf'4 } \layout {} }`);
  assert.deepEqual(score.measures[0].events.map(eventDuration),[
    duration(1,12),duration(1,12),duration(1,12),duration(3,4)
  ]);
  assert.equal(score.measures[0].events[0].dynamic,'p');
  assert.equal(pitchLabel(score.measures[0].events[1].pitches[0]),'E♭4');
  delete score.sourceExtensions.lilyCurrent;
  assert.deepEqual(parseLilyPond(lilyPondSource(score)).measures[0].events.map(eventDuration),score.measures[0].events.map(eventDuration));
});

test('rejects includes, Scheme, unsupported commands and wrong bar lengths',()=>{
  assert.throws(()=>parseLilyPond(String.raw`\include "other.ly" { c'4 }`),/Line 1.*include/);
  assert.throws(()=>parseLilyPond(String.raw`{ #(display "never runs") c'4 }`),/Line 1.*#/);
  assert.throws(()=>parseLilyPond(String.raw`{ c'4 \custom }`),/Line 1.*custom/);
  assert.throws(()=>parseLilyPond(String.raw`{ c'4 | d'4 }`),/Bar check failed at measure 1/);
});

test('lyrics, multi-note slurs and two volta endings survive regenerated LilyPond',()=>{
  const s=parseLilyPond(String.raw`\score { << \new Staff { \repeat volta 2 { c'4( d' e' f') } \alternative { { g'1 } { a'1 } } } \addlyrics { one two three four five six } >> }`);
  delete s.sourceExtensions.lilyCurrent;
  const copy=parseLilyPond(lilyPondSource(s));
  assert.deepEqual(copy.measures.map(m=>m.ending),[undefined,1,2]);
  assert.deepEqual(copy.measures.flatMap(m=>m.events.map(e=>e.lyric)),['one','two','three','four','five','six']);
  assert.equal(copy.measures[0].events[0].slurTo,copy.measures[0].events[3].id);
});
