import test from 'node:test';
import assert from 'node:assert/strict';
import {demoScore} from '../src/music/model/score.js';
import {readSMF,writeSMF} from '../src/formats/midi.js';
import {openScoreFile} from '../src/formats/interchange.js';
import midiFile from '../src/formats/vendor/midi-file.js';

test('MIDI 0 and 1 carry notes, velocity, tempo and channel events', () => {
  const score=demoScore();
  score.parts[0].midiEvents=[
    {type:'programChange',programNumber:10,tick:0},
    {type:'controller',controllerType:64,value:127,tick:1},
    {type:'pitchBend',value:900,tick:2}
  ];
  for(const format of [0,1]) {
    const output=writeSMF(score,format);
    const parsed=midiFile.parseMidi(output);
    assert.equal(parsed.header.format,format);
    const events=parsed.tracks.flat();
    assert.equal(events.filter(event=>event.type==='noteOn').length,7);
    assert.equal(events.find(event=>event.type==='setTempo').microsecondsPerBeat,625000);
    const imported=readSMF(output);
    assert.equal(imported.bpm,96);
    assert.deepEqual(imported.parts[0].midiEvents.map(({type,tick})=>[type,tick]),
      [['programChange',0],['controller',1],['pitchBend',2]]);
    assert.deepEqual(imported.sourceExtensions.original,[...output]);
  }
});

test('the legacy Overture message directs users to the local conversion workflow', async () => {
  await assert.rejects(openScoreFile(new File(['OVSC'],'legacy.ove')), /export it as MusicXML/);
});
