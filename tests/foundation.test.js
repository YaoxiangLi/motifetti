import test from 'node:test';
import assert from 'node:assert/strict';
import { duration, newScore } from '../src/music/model/score.js';
import { FormatRegistry } from '../src/formats/registry.js';
test('exact durations including dotted and tuplet values', () => {
  assert.deepEqual(duration(6, 16), {
    numerator: 3,
    denominator: 8
  });
  assert.deepEqual(duration(2, 24), {
    numerator: 1,
    denominator: 12
  });
  assert.throws(() => duration(1, 0));
  assert.notEqual(newScore().parts, newScore().parts);
});
test('empty format registry reports no capabilities', async () => {
  const registry = new FormatRegistry();
  assert.equal(await registry.detect(new Blob()), null);
  assert.deepEqual(registry.exporters(), []);
});
