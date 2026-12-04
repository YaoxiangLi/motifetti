import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeMono} from '../src/modules/midi/analyze.js';
import {encodeWave} from '../src/core/wave.js';
import {project,validate,ticksLength} from '../src/modules/midi/model.js';
import {voicing,rhythmMatches} from '../src/modules/practice/theory.js';

test('monophonic transcription recovers a stepped melody and rejects silence',()=>{
  const tones=[220,246.94,261.63,293.66];
  const samples=Float32Array.from({length:16000},(_,i)=>.4*Math.sin(2*Math.PI*tones[Math.floor(i/4000)]*i/8000));
  assert.deepEqual(analyzeMono(samples,8000).segments.map(n=>n.pitch),[57,59,60,62]);
  assert.deepEqual(analyzeMono(new Float32Array(16000),8000),{segments:[],bpm:null,key:null});
});

test('WAV contains signed interleaved stereo PCM',()=>{
  const bytes=new DataView(encodeWave({numberOfChannels:2,length:2,sampleRate:44100,getChannelData:i=>i?[1,0]:[-1,.5]}));
  assert.equal(bytes.byteLength,52);assert.equal(bytes.getInt16(44,true),-32768);
  assert.equal(bytes.getInt16(46,true),32767);assert.equal(bytes.getInt16(48,true),16384);
});
test('trimmed audio extends projects in musical time and validates its signal chain',()=>{
  const song=project(),r={id:'take',name:'Take',source:'data:audio/wav;base64,AAAA',start:480,duration:4,trimIn:1,trimOut:4,gain:1,pan:0,fadeIn:.1,fadeOut:.1,effects:['compress','highpass']};
  song.audioRegions=[r];validate(song);assert.equal(ticksLength(song),3360);
  r.effects.push('unknown');assert.throws(()=>validate(song),/effect chain/);
});
test('inversions and tempo-independent rhythm grading',()=>{
  assert.deepEqual(voicing(60,[0,4,7],1),[64,67,72]);
  assert.equal(rhythmMatches([100,500,700,1500],[1,.5,2]),true);
  assert.equal(rhythmMatches([100,500,900,1300],[1,.5,2]),false);
});
