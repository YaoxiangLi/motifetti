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

import {repertoire} from '../src/music/repertoire/library.js';
import {repertoireProject} from '../src/modules/midi/repertoire.js';
import {ticksLength} from '../src/modules/midi/model.js';

test('all ten Studio arrangements include ordered lyrics through the last section',()=>{
  const songs=[sinianProject(),...repertoire.map(piece=>repertoireProject(piece.id))];
  assert.equal(songs.length,10);
  for(const song of songs) {
    assert.equal(song.lyrics[0].tick,0);
    assert.ok(song.lyrics.every((line,i)=>line.text && (!i || line.tick>song.lyrics[i-1].tick)));
    const sections=song.tracks[0].clips.filter(clip=>clip.section);
    for(const section of sections) assert.ok(song.lyrics.some(line=>line.tick===section.start),song.title+' '+section.name);
    assert.ok(song.lyrics.at(-1).tick<ticksLength(song));
  }
});
