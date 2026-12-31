import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindOfChord, nextWalkingNote, scoreOfStep } from '../../src/compose/walking-bass.js';
import { createRandom } from '../../src/core/random.js';
import { WALKING_WEIGHTS } from '../../src/learned/jazz-bass.js';

/** The last beat of a bar of F minor that leads to B flat. */
const PLACE = {
  previous: 32,
  lastStep: 3,
  beat: 3,
  chord: { rootPc: 5, kind: 'minor' },
  nextRootPc: 10,
  isNewChord: true
};

test('seventh chords are told apart by their notes', () => {
  assert.equal(kindOfChord([0, 3, 7, 10]), 'minor');
  assert.equal(kindOfChord([0, 4, 7, 11]), 'major');
  assert.equal(kindOfChord([0, 4, 7, 10]), 'dominant');
  assert.equal(kindOfChord([0, 3, 6, 10]), 'diminished');
});

test('a semitone below the next root leads to it better than a third below', () => {
  const score = step => scoreOfStep(WALKING_WEIGHTS, PLACE, step).score;
  assert.ok(score(1) > score(-1));
});

test('the next note is an allowed one, and the nearest of them when all are far away', () => {
  const random = createRandom(1);
  for (let draw = 0; draw < 100; draw++) {
    assert.ok([29, 33, 41].includes(nextWalkingNote(random, WALKING_WEIGHTS, PLACE, [29, 33, 41, 60])));
  }
  assert.equal(nextWalkingNote(random, WALKING_WEIGHTS, PLACE, [50, 60]), 50);
});
