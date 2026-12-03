import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, frequency, midiOf, PitchTracker, tunings, parseNote, noteName } from '../src/modules/tuner/pitch.js';
test('guitar strings, detuning, amplitudes, harmonics and seeded noise', () => {
  let seed = 23;
  for (const rate of [44100, 48000, 96000]) for (const midi of tunings['Standard E']) for (const cents of [-21, 0, 17]) for (const amplitude of [.04, .5]) {
    const hz = frequency(midi + cents / 100);
    const buffer = Float32Array.from({
      length: 8192
    }, (_, i) => {
      const t = 2 * Math.PI * hz * i / rate;
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
      return amplitude * (Math.sin(t) + 1.3 * Math.sin(2 * t) + .4 * Math.sin(3 * t) + .015 * (seed / 2 ** 32 - .5));
    });
    assert.ok(Math.abs(1200 * Math.log2(detectPitch(buffer, rate).hz / hz)) < 1);
  }
});
test('silence, note transitions, alternate tunings and calibration', () => {
  assert.equal(detectPitch(new Float32Array(4096), 48000), null);
  const tracker = new PitchTracker();
  assert.deepEqual([110, 110, 220, 220].map(x => tracker.update(x)), [null, 110, 110, 220]);
  for (const notes of Object.values(tunings)) for (const midi of notes) {
    assert.equal(parseNote(noteName(midi)), midi);
    assert.equal(midiOf(frequency(midi, 442), 442), midi);
  }
});
test('clean tones and noise floor', () => {
  for (const rate of [44100, 48000]) for (const midi of tunings['Standard E']) {
    const hz = frequency(midi);
    const wave = Float32Array.from({
      length: 4096
    }, (_, i) => .1 * Math.sin(2 * Math.PI * i * hz / rate));
    const result = detectPitch(wave, rate);
    assert.ok(result.confidence > .99);
    assert.ok(Math.abs(1200 * Math.log2(result.hz / hz)) < 1);
  }
  let seed = 3;
  const noise = Float32Array.from({
    length: 4096
  }, () => {
    seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
    return .2 * (seed / 2 ** 32 - .5);
  });
  assert.equal(detectPitch(noise, 48000), null);
});

test('decaying plucks across standard and dropped tunings retain the fundamental', () => {
  const rate = 48000;
  for (const midi of [36, 40, 45, 59, 64]) {
    for (const offset of [-14, 8]) {
      const hz = frequency(midi + offset / 100);
      for (const amplitude of [.025, .18]) {
        const frame = Float32Array.from({length:4096}, (_, i) => {
          const t = i / rate;
          const phase = 2 * Math.PI * t * hz;
          return amplitude * (
            Math.exp(-t * 5) * Math.sin(phase) +
            1.35 * Math.exp(-t * 10) * Math.sin(phase * 2) +
            .55 * Math.exp(-t * 15) * Math.sin(phase * 3)
          );
        });
        const result = detectPitch(frame, rate);
        assert.ok(result, 'pitch found for MIDI note ' + midi);
        assert.ok(Math.abs(1200 * Math.log2(result.hz / hz)) < 2);
      }
    }
  }
});
