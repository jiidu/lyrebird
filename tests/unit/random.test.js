import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../../src/core/random.js';

const DRAWS = 20000;

test('a weighted choice follows its weights and never takes what has none', () => {
  const random = createRandom(1);
  const counts = { note: 0, rest: 0, never: 0 };
  for (let draw = 0; draw < DRAWS; draw++) {
    counts[random.weighted({ note: 3, rest: 1, never: 0 })]++;
  }
  assert.equal(counts.never, 0);
  assert.ok(Math.abs(counts.note / DRAWS - 0.75) < 0.02);
});

test('a weighted choice needs something to choose from', () => {
  assert.throws(() => createRandom(1).weighted({ note: 0 }), /all zero/);
});
