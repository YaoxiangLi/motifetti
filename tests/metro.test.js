import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tapTempo, position, pulseDuration, progression, demoPresets } from '../src/modules/metronome/rhythm.js';
import { Scheduler } from '../src/modules/metronome/scheduler.js';
test('tap tempo rejects a missed beat', () => assert.equal(tapTempo([0, 500, 1000, 2000, 2500]), 120));
test('compound meter cycles all subdivisions in the bar', () => {
  const settings = {
    beats: 6,
    bpm: 120,
    division: 3
  };
  assert.deepEqual(position(17, settings), {
    beat: 5,
    sub: 2
  });
  assert.deepEqual(position(18, settings), {
    beat: 0,
    sub: 0
  });
  assert.equal(pulseDuration(settings) * 18, 3);
});
test('practice interpolation and stepped descending sessions', () => {
  const c = {
    start: 120,
    end: 60,
    mode: 'Automator',
    duration: 20,
    stages: 3,
    stageDuration: 10
  };
  assert.equal(progression(c, 10).bpm, 90);
  assert.deepEqual(progression({
    ...c,
    mode: 'Warmup'
  }, 21), {
    stage: 3,
    duration: 30,
    bpm: 60,
    complete: false
  });
});
test('scheduler starts once, places notes on the audio clock and cancels pending notes', () => {
  const starts = [],
    stops = [];
  const param = {
    setValueAtTime() {},
    exponentialRampToValueAtTime() {}
  };
  const ctx = {
    currentTime: 1,
    createGain: () => ({
      gain: param,
      connect() {}
    }),
    createOscillator: () => ({
      frequency: param,
      connect: n => n,
      start: t => starts.push(t),
      stop: t => stops.push(t)
    })
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
  const scheduler = new Scheduler(ctx, demoPresets[0].settings, () => {});
  try {
    scheduler.start();
    scheduler.start();
    assert.deepEqual(starts, [1.045]);
    scheduler.pause();
    assert.equal(scheduler.index, 0);
    assert.equal(stops.length, 2);
  } finally {
    scheduler.stop();
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});
test('three against four has three counterpulses across a bar including the shared downbeat', async () => {
  const {
    audiblePulse
  } = await import('../src/modules/metronome/rhythm.js');
  const settings = demoPresets.at(-1).settings;
  assert.deepEqual(Array.from({
    length: 12
  }, (_, index) => audiblePulse(index, settings)), [0, null, null, 1, 2, null, 1, null, 2, 1, null, null]);
});
test('scheduled pulse deadlines retain phase over a simulated hour of irregular callbacks', t => {
  let callback;
  t.mock.method(globalThis, 'setTimeout', fn => {
    callback = fn;
    return 1;
  });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  const context = {
    currentTime: 0
  };
  const settings = {
    ...demoPresets[0].settings,
    bpm: 137,
    division: 4,
    muted: true
  };
  const interval = pulseDuration(settings);
  let count = 0;
  const scheduler = new Scheduler(context, settings, () => {}, deadline => {
    assert.ok(Math.abs(deadline - (.045 + count * interval)) < .000001);
    count++;
  });
  try {
    scheduler.start();
    for (let tick = 0; context.currentTime < 3600; tick++) {
      context.currentTime += [.018, .031, .024][tick % 3];
      callback();
    }
    assert.ok(count > 32000);
  } finally {
    scheduler.stop();
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});
test('swing keeps beat duration and gap training mutes complete bars', async () => {
  const {stepSeconds, audiblePulse} = await import('../src/modules/metronome/rhythm.js');
  const settings = {...demoPresets[0].settings, bpm:120, division:2, swing:60, silentEvery:2};
  assert.equal(stepSeconds(settings,0), .3);
  assert.equal(stepSeconds(settings,1), .2);
  for(let i=8;i<16;i++) assert.equal(audiblePulse(i,settings),null);
  assert.equal(audiblePulse(16,settings),0);
  assert.equal(stepSeconds({...settings,division:3},1),1/6);
});

test('6/8 preserves existing eighth-note timing and supports two dotted-quarter beats', async () => {
  const {groupedAccents, stepSeconds, audiblePulse} = await import('../src/modules/metronome/rhythm.js');
  const settings = {...demoPresets[0].settings, bpm:60, beats:6, unit:8};
  assert.equal(6 * stepSeconds(settings, 0), 6);
  settings.dottedPulse = true;
  settings.accents = groupedAccents([3, 3]);
  assert.equal(6 * stepSeconds(settings, 0), 2);
  assert.deepEqual(Array.from({length:6}, (_, index) => audiblePulse(index, settings)), [0,1,1,0,1,1]);
  assert.deepEqual(groupedAccents([2,2,3]), [2,1,2,1,2,1,1]);
  assert.deepEqual(groupedAccents([3,2,2]), [2,1,1,2,1,2,1]);
});

test('count-in wraps to normal beat positions and bypasses gap bars', async () => {
  const {audiblePulse} = await import('../src/modules/metronome/rhythm.js');
  const settings = {...demoPresets[0].settings, silentEvery:2};
  assert.deepEqual(position(-4, settings), {beat:0, sub:0});
  assert.deepEqual(position(-1, settings), {beat:3, sub:0});
  assert.equal(audiblePulse(-4, settings), 0);
  assert.equal(audiblePulse(4, settings), null);
});
