import test from 'node:test';
import assert from 'node:assert/strict';
import {repertoire,repertoireScore} from '../src/music/repertoire/library.js';
import {repertoireProject} from '../src/modules/midi/repertoire.js';
import {midiPitch} from '../src/music/model/score.js';
import {PPQ} from '../src/modules/midi/model.js';

for(const {id,title,bpm} of repertoire) test(title+' agrees across staff, tablature and Studio',()=>{
  const score=repertoireScore(id), studio=repertoireProject(id);
  assert.equal(studio.title,score.metadata.title);
  assert.equal(studio.tempos[0].microseconds,Math.round(6e7/bpm));
  for(const [partIndex,part] of score.parts.entries()) {
    const clips=studio.tracks[partIndex].clips;
    assert.equal(clips.length,score.measures.length);
    for(const [i,bar] of score.measures.entries()) {
      let tick=0;
      const expected=[];
      for(const entry of bar.events.filter(event=>event.partId===part.id)) {
        const length=4*PPQ/entry.value;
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
    assert.deepEqual(score.measures.flatMap(bar=>bar.rehearsal||[]),['Intro · 4 beats','Sing','Sing again','Ending']);
    assert.equal(studio.tracks.length,3);
    assert.ok(studio.tracks.slice(1).every(track=>track.clips[0].start===4*PPQ));
  }
});
