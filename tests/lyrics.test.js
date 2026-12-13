import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLyrics} from '../src/modules/midi/lyrics.js';
import {sinianProject} from '../src/modules/midi/sinian.js';
import {PPQ,validate} from '../src/modules/midi/model.js';

test('timestamps follow the project tempo map, including repeated LRC tags',()=>{
  const song=sinianProject();
  song.lyrics=parseLyrics('[offset:500]\n[00:09.50][00:04.50]同一句\n[00:12.00]下一句',song);
  assert.deepEqual(song.lyrics.map(l=>l.tick),[4320,8640,10800]);
  validate(song);
  assert.throws(()=>parseLyrics('[04:00]超时',song));
  assert.throws(()=>parseLyrics('[00:01]开始\n未标记',song));
});

test('numbered endings follow both vocal passes and the interlude',()=>{
  const text='歌词段落：'+'乐/句，'.repeat(10)+'（1甲）一，二。////（2乙）三，四。五。';
  const lines=parseLyrics(text,sinianProject());
  assert.equal(lines.length,30);
  assert.deepEqual([0,14,15,29].map(i=>lines[i].tick/(4*PPQ)+1),[5,45,52,92]);
  assert.equal(lines.at(-1).text,'五。');
});
