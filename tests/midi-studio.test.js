import assert from 'node:assert/strict';
import {test} from 'node:test';
import {webcrypto} from 'node:crypto';
import {PPQ,project,example,note,clock,transform,stackChord,spreadChord,validate} from '../src/modules/midi/model.js';
import midiFile from '../src/formats/vendor/midi-file.js';
import {readSequence,writeSequence} from '../src/formats/midi-sequence.js';
import {compileSequence,midiBytes,MIDITransport} from '../src/modules/midi/playback.js';

globalThis.crypto??=webcrypto;

test('tempo map converts ticks and seconds in both directions',()=>{
  const time=clock([{tick:0,microseconds:500000},{tick:PPQ,microseconds:1000000}]);
  assert.equal(time.secondsAt(PPQ*2),1.5);
  assert.equal(time.tickAt(1),PPQ*1.5);
  assert.equal(time.tickAt(time.secondsAt(2177)),2177);
});

test('editing operations preserve integer ticks and clamp MIDI ranges',()=>{
  const song=project(), item=song.tracks[0].clips[0];
  const base=note(60,140,122,90);
  const notes=[base,...stackChord(base,[4,7])];
  transform(notes,'quantize',0,120);
  assert.deepEqual(notes.map(n=>n.start),[120,120,120]);
  spreadChord(notes,60);
  assert.deepEqual(notes.map(n=>n.start),[120,180,240]);
  transform(notes,'transpose',120,60);
  transform(notes,'velocity',200,60);
  transform(notes,'humanize',10,60,()=>0);
  assert.deepEqual(notes.map(n=>[n.pitch,n.velocity,n.start,n.length]),[[127,127,110,60],[127,127,170,60],[127,127,230,60]]);
  item.notes=notes;
  assert.equal(validate(song),song);
  base.length=item.length;
  assert.throws(()=>validate(song),/outside its clip/);
});

for(const format of [0,1]) test('SMF '+format+' preserves channel notes, timing and supported automation',()=>{
  const song=example();
  song.tempos.push({tick:PPQ*2,microseconds:650000});
  song.meters.push({tick:PPQ*2,beats:7,unit:8});
  song.tracks[1].controls.push({tick:120,type:'controller',controllerType:64,value:127},
    {tick:240,type:'pitchBend',value:-180},{tick:480,type:'programChange',programNumber:36});
  const bytes=writeSequence(song,format);
  assert.equal(bytes[9],format);
  const copy=readSequence(bytes);
  const flatten=sequence=>sequence.tracks.flatMap(t=>t.clips.flatMap(c=>c.notes.map(n=>
    [t.channel,n.pitch,n.start+c.start,n.length,n.velocity].join(':')))).sort();
  assert.deepEqual(flatten(copy),flatten(song));
  assert.deepEqual(copy.tempos,song.tempos);
  assert.deepEqual(copy.meters,song.meters);
  assert.deepEqual(copy.tracks.find(t=>t.channel===1).controls.slice(1),song.tracks[1].controls);
  assert.throws(()=>readSequence(new Uint8Array(8)),/Standard MIDI/);
});

test('routing chases prior controller values, clips note boundaries and honors solo',()=>{
  const song=example();
  song.tracks[1].solo=true;
  song.tracks[1].controls.push({tick:0,type:'controller',controllerType:64,value:127});
  const result=compileSequence(song,60,480,true);
  assert.deepEqual(result.midi.map(e=>e.bytes),[[0xc1,33],[0xb1,64,127],[0x91,36,83],[0x81,36,0]]);
  assert.equal(result.midi[0].at,.0625);
  assert.equal(result.midi.at(-1).at,.4375);
  assert.equal(compileSequence(song,60,480,false).notes.length,1);
  assert.deepEqual(midiBytes([0x92,64,0]),{channel:2,type:'off',pitch:64});
  assert.deepEqual(midiBytes([0xe2,0,64]),{channel:2,type:'pitchBend',value:0});
});

test('import preserves uneditable events in a native backup and rejects truncated track chunks',()=>{
  const bytes=new Uint8Array(midiFile.writeMidi({header:{format:0,ticksPerBeat:960},tracks:[[
    {type:'marker',deltaTime:0,text:'Verse'},
    {type:'noteOn',deltaTime:0,channel:0,noteNumber:66,velocity:80},
    {type:'channelAftertouch',deltaTime:100,channel:0,amount:55},
    {type:'noteOff',deltaTime:380,channel:0,noteNumber:66,velocity:0},
    {type:'endOfTrack',deltaTime:0}
  ]]}));
  const song=readSequence(bytes);
  assert.equal(song.importedResolution,960);
  assert.equal(song.tracks[0].clips[0].notes[0].length,240);
  assert.deepEqual(song.sourceEvents.map(({type,tick})=>[type,tick]),[['marker',0],['channelAftertouch',50]]);
  assert.equal(readSequence(writeSequence(song)).sourceEvents,undefined);
  assert.throws(()=>readSequence(bytes.slice(0,-1)),/declared length/);
});

test('hardware transport queues timestamped events without opening a Web Audio context',()=>{
  const messages=[];
  const output={
    send(bytes,timestamp) {messages.push({bytes,timestamp});},
    clear() {messages.push({clear:true});}
  };
  const timeline={midi:[{at:0,bytes:[0x90,60,90]},{at:.025,bytes:[0x80,60,0]}]};
  const transport=new MIDITransport();
  try {
    transport.play(timeline,0,.1,true,()=>{},output);
    assert.ok(transport.running);
    assert.deepEqual(messages.slice(0,2).map(event=>event.bytes),timeline.midi.map(event=>event.bytes));
    assert.ok(messages[1].timestamp>messages[0].timestamp);
  } finally {
    transport.stop();
  }
  assert.ok(messages.some(event=>event.clear));
  assert.deepEqual(messages.at(-1).bytes,[0xb0,120,0]);
});
