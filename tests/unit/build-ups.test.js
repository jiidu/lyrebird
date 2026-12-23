import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLLS, addBuildUp, createBuildUps } from '../../src/compose/build-ups.js';
import { createRandom } from '../../src/core/random.js';

/** The notes that a build-up writes before beat 16. */
function notesOf(buildUp) {
  const notes = [];
  const builder = {
    note: (channel, beat, midi, duration, velocity, extra) =>
      notes.push({ channel, beat, duration, velocity, ...extra })
  };
  addBuildUp(builder, buildUp, 16, { rollBeats: 8, riserBeats: 16 });
  return notes;
}

for (const [name, roll] of Object.entries(ROLLS)) {
  test(`the ${name} roll gets louder and never plays over the downbeat it leads to`, () => {
    const hits = notesOf({ drum: 'snare', roll, riser: null });
    assert.ok(hits.length > 8);
    hits.slice(1).forEach((hit, index) => assert.ok(hit.velocity > hits[index].velocity));
    assert.ok(hits[0].beat === 8 && hits.at(-1).beat < 15.95);
  });
}

test('a riser ends on the downbeat, and works without a roll', () => {
  const [riser, ...others] = notesOf({ drum: null, riser: 'riser' });
  assert.equal(others.length, 0);
  assert.equal(riser.beat + riser.duration, 16);
});

test('no build-up follows itself, and all of them come up', () => {
  const choices = ['one', 'two', 'three'];
  const next = createBuildUps(createRandom(1), choices);
  const drawn = Array.from({ length: 40 }, next);
  drawn.slice(1).forEach((choice, index) => assert.notEqual(choice, drawn[index]));
  assert.equal(new Set(drawn).size, choices.length);
});
