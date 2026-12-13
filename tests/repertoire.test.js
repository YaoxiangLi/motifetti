import {sinian,sinianProject} from '../src/modules/midi/sinian.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {repertoire,repertoireScore} from '../src/music/repertoire/library.js';
import {repertoireProject} from '../src/modules/midi/repertoire.js';
import {eventDuration,timeNumber,midiPitch} from '../src/music/model/score.js';
import {compileSequence} from '../src/modules/midi/playback.js';
import {PPQ,clock,ticksLength} from '../src/modules/midi/model.js';

for(const {id,title,bpm,seconds,verses} of repertoire) test(title+' agrees across staff, tablature and Studio',()=>{
  const score=repertoireScore(id), studio=repertoireProject(id);
  const end=ticksLength(studio);
  const duration=clock(studio.tempos).secondsAt(end);
  assert.equal(Math.round(duration),seconds);
  assert.equal(score.measures.at(-1).barline,'final');
  const cues=studio.tracks[0].clips.filter(clip=>clip.section);
  assert.equal(cues.length,verses+2);
  assert.equal(cues.at(-1).name,'Ending');
  const timeline=compileSequence(studio,0,end,false);
  assert.equal(timeline.notes[0].at,0);
  assert.equal(Math.max(...timeline.notes.map(note=>note.end)),duration);
  assert.equal(studio.title,score.metadata.title);
  assert.equal(studio.tempos[0].microseconds,Math.round(6e7/bpm));
  for(const [partIndex,part] of score.parts.entries()) {
    const clips=studio.tracks[partIndex].clips;
    assert.equal(clips.length,score.measures.length);
    for(const [i,bar] of score.measures.entries()) {
      let tick=0;
      const expected=[];
      for(const entry of bar.events.filter(event=>event.partId===part.id)) {
        const length=4*PPQ*timeNumber(eventDuration(entry));
        assert.equal(new Set(entry.pitches.map(p=>p.string)).size,entry.pitches.length);
        for(const p of entry.pitches) {
          assert.equal(midiPitch(p),part.tuning[p.string-1]+p.fret);
          expected.push([midiPitch(p),tick,length]);
        }
        tick+=length;
      }
      assert.equal(tick,PPQ*4);
      assert.equal(clips[i].start,tick*i);
      assert.deepEqual(clips[i].notes.map(n=>[n.pitch,n.start,n.length]),expected);
    }
  }
  if(id==='mountains') {
    assert.deepEqual(score.measures.flatMap(bar=>bar.rehearsal||[]),['Intro · 4 beats','Sing','Sing again','Final round','Ending']);
    assert.equal(studio.tracks.length,3);
    assert.ok(studio.tracks.slice(1).every(track=>track.clips[0].start===4*PPQ));
  }
});


test('思念 has two vocal passes, a tempo return and independently mutable flute',()=>{
  const song=sinianProject();
  const end=ticksLength(song);
  assert.equal(end,96*4*PPQ);
  assert.equal(Math.round(clock(song.tempos).secondsAt(end)),sinian.seconds);
  assert.equal(song.tempos.at(-1).microseconds,song.tempos[0].microseconds);
  const sections=song.tracks[0].clips;
  assert.deepEqual(sections.filter(c=>c.name.startsWith('主歌')).map(c=>c.start/(4*PPQ)+1),[5,52]);
  const flute=song.tracks.find(track=>track.program===73);
  assert.ok(compileSequence(song,0,end,false).notes.some(n=>n.program===73));
  flute.mute=true;
  const backing=compileSequence(song,0,end,false);
  assert.ok(backing.notes.length>0 && backing.notes.every(n=>n.program!==73));
});
