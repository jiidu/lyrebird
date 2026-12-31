import { test } from 'node:test';
import assert from 'node:assert/strict';
import { improviseEnding, improviseNote, improviseRhythm, placeCells } from '../../src/compose/improvise.js';
import { RHYTHM_CELLS, chordKind, motionOf } from '../../src/compose/solo-features.js';
import { createRandom } from '../../src/core/random.js';
import { JAZZ_SOLOS } from '../../src/learned/jazz-solos.js';

const CALM_CELLS = ['rest', 'beat', 'eighths', 'offbeat'];
const D_MINOR_SEVENTH = { rootPc: 2, intervals: [0, 3, 7, 10], pitchClasses: [2, 5, 9, 0] };
const D_DORIAN = [2, 4, 5, 7, 9, 11, 0];
const RANGE = { low: 55, high: 74 };
const LINES = 200;

test('a phrase has the length that was asked for, only the allowed cells, and a note in its first and last beat', () => {
  const random = createRandom(1);
  for (let beats = 1; beats <= 8; beats++) {
    const cells = improviseRhythm(JAZZ_SOLOS, { startBeat: 1, beats, allowedCells: CALM_CELLS }, random);
    assert.equal(cells.length, beats);
    assert.ok(cells.every(cell => CALM_CELLS.includes(cell)));
    assert.ok(cells[0] !== 'rest' && cells.at(-1) !== 'rest');
    assert.notEqual(improviseEnding(JAZZ_SOLOS, CALM_CELLS, random), 'rest');
  }
});

test('the notes of a phrase come in order, where the soloists were heard to place them', () => {
  const notes = placeCells(['offbeat', 'triplet', 'rest', 'beat'], JAZZ_SOLOS.touch);
  const { beat, middle, offbeat } = JAZZ_SOLOS.touch;
  assert.deepEqual(
    notes.map(({ offset }) => offset),
    [offbeat, 1 + beat, 1 + middle, 1 + offbeat, 3 + beat]
  );
});

test('a line stays in its range, resolves its passing notes by a semitone and comes to rest on the chord', () => {
  const random = createRandom(2);
  let passingNotes = 0;
  for (let count = 0; count < LINES; count++) {
    let line = { midi: 62, before: 'start', isPassing: false };
    for (let index = 0; index < 8; index++) {
      const options = {
        chord: D_MINOR_SEVENTH,
        scale: D_DORIAN,
        range: RANGE,
        isOnBeat: index % 2 === 0,
        isLast: index === 7,
        mayPass: index % 2 === 1 && index < 6
      };
      const next = improviseNote(JAZZ_SOLOS, line, options, random);
      assert.ok(next.midi >= RANGE.low && next.midi <= RANGE.high);
      assert.ok(D_DORIAN.includes(next.midi % 12) || (next.isPassing && !options.isOnBeat));
      if (line.isPassing) {
        passingNotes++;
        assert.ok(D_DORIAN.includes(next.midi % 12) && Math.abs(next.midi - line.midi) === 1);
      }
      line = next;
    }
    assert.ok(D_MINOR_SEVENTH.pitchClasses.includes(line.midi % 12));
  }
  assert.ok(passingNotes > 0);
});

test('every table that an improvised line may ask for has been learned', () => {
  const motions = ['start', ...[-3, -1, 0, 1, 3].map(motionOf)];
  assert.ok(motions.every(motion => JAZZ_SOLOS.intervals[motion]));
  for (const intervals of [
    [0, 4, 7, 11],
    [0, 3, 7, 10],
    [0, 4, 7, 10],
    [0, 3, 6, 10]
  ]) {
    ['beat', 'between'].forEach(place => assert.ok(JAZZ_SOLOS.degrees[`${chordKind(intervals)} ${place}`]));
  }
  for (const cell of Object.keys(RHYTHM_CELLS)) {
    ['strong', 'weak'].forEach(strength => assert.ok(JAZZ_SOLOS.cells[`${cell} ${strength}`]));
  }
});
