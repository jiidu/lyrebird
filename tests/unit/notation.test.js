import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNotes, parsePattern, patternLength } from '../../src/music/notation.js';
import { SongBuilder } from '../../src/music/song-builder.js';
import { createRandom } from '../../src/core/random.js';

test('the note notation reads notes, rests, chords and repeated lengths', () => {
  const events = parseNotes('C4/1 E4/0.5 G4 r/1 [C4,E4,G4]/2');
  assert.deepEqual(events, [
    { beat: 0, midis: [60], duration: 1 },
    { beat: 1, midis: [64], duration: 0.5 },
    { beat: 1.5, midis: [67], duration: 0.5 },
    { beat: 3, midis: [60, 64, 67], duration: 2 }
  ]);
  assert.throws(() => parseNotes('C4/1 nonsense'));
});

test('drum patterns give velocities per symbol and ignore spacing', () => {
  assert.deepEqual(parsePattern('X... x.g.'), [
    { step: 0, velocity: 1 },
    { step: 4, velocity: 0.78 },
    { step: 6, velocity: 0.32 }
  ]);
  assert.equal(patternLength('x... x... | x... x...'), 16);
  assert.throws(() => parsePattern('x?..'));
});

test('the builder swings off-beat 16ths, sorts events and checks channels', () => {
  const builder = new SongBuilder({ bpm: 120, swing: 1 });
  builder.channel('hat', { instrument: 'closedHat' });
  builder.pattern('hat', 0, 'xxxx............');
  const song = builder.build({ lengthBeats: 4 });
  const beats = song.events.map(event => event.beat);
  assert.deepEqual(
    beats.map(beat => Math.round(beat * 1000) / 1000),
    [0, 0.333, 0.5, 0.833]
  );
  assert.throws(() => builder.note('missing', 0, 'C4', 1));
});

test('the same seed gives the same random sequence', () => {
  const first = createRandom('seed');
  const second = createRandom('seed');
  const values = Array.from({ length: 5 }, () => first.next());
  assert.deepEqual(
    values,
    Array.from({ length: 5 }, () => second.next())
  );
  assert.ok(values.every(value => value >= 0 && value < 1));
});
