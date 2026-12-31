import { test } from 'node:test';
import assert from 'node:assert/strict';
import { improviseEnding, improviseNote, improviseRhythm, placeCells } from '../../src/compose/improvise.js';
import { REST, cellContext, chordKind, motionOf, paceOf } from '../../src/compose/solo-features.js';
import { createRandom } from '../../src/core/random.js';
import { JAZZ_SOLOS } from '../../src/learned/jazz-solos.js';

const D_MINOR_SEVENTH = { rootPc: 2, intervals: [0, 3, 7, 10], pitchClasses: [2, 5, 9, 0] };
const D_DORIAN = [2, 4, 5, 7, 9, 11, 0];
const RANGE = { low: 55, high: 74 };
const LINES = 200;

const offsetsOf = cells => placeCells(JAZZ_SOLOS, cells).map(({ offset }) => offset);

test('a phrase has the length that was asked for, a note in its first and last beat, and only gaps that can be played', () => {
  const random = createRandom(1);
  for (const shortestGap of [0.1, 0.2, 0.3]) {
    for (let count = 0; count < LINES; count++) {
      const beats = 1 + (count % 12);
      const cells = improviseRhythm(JAZZ_SOLOS, { startBeat: count, beats, shortestGap }, random);
      assert.equal(cells.length, beats);
      assert.ok(cells[0] !== REST && cells.at(-1) !== REST);
      const offsets = offsetsOf(cells);
      assert.ok(offsets.slice(1).every((offset, index) => offset - offsets[index] >= shortestGap - 1e-9));
      assert.notEqual(improviseEnding(JAZZ_SOLOS, { previous: cells[0], shortestGap }, random), REST);
    }
  }
});

test('the notes of a phrase come in order, where the soloists were heard to place them', () => {
  const [beat, offbeat] = JAZZ_SOLOS.cells['2:12'];
  const [lateOffbeat] = JAZZ_SOLOS.cells['2:2'];
  const notes = placeCells(JAZZ_SOLOS, ['2:2', '2:12', REST, '2:2']);
  assert.deepEqual(notes, [
    { offset: lateOffbeat, isOnBeat: false },
    { offset: 1 + beat, isOnBeat: true },
    { offset: 1 + offbeat, isOnBeat: false },
    { offset: 3 + lateOffbeat, isOnBeat: false }
  ]);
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
  for (const cell of [REST, ...Object.keys(JAZZ_SOLOS.cells)]) {
    [0, 1].forEach(beat => assert.ok(JAZZ_SOLOS.nextCells[cellContext(cell, beat)], `${cell} at ${beat}`));
    assert.ok(JAZZ_SOLOS.lastCells[paceOf(cell)], cell);
  }
});

test('the tables remember only what came right before, which is too little to give a melody back', () => {
  const paces = new Set([REST, ...Object.keys(JAZZ_SOLOS.cells)].map(paceOf));
  assert.ok(Object.keys(JAZZ_SOLOS.nextCells).length <= 2 * paces.size);
  assert.ok(Object.keys(JAZZ_SOLOS.intervals).length <= 6);
});
