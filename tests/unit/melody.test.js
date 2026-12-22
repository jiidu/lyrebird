import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey, chordContains, isInKey } from '../../src/core/theory.js';
import { createRandom } from '../../src/core/random.js';
import { chordTimeline, chordAt, functionalProgression } from '../../src/compose/harmony.js';
import { generateMelody, phrasePlan, RHYTHM_STYLES } from '../../src/compose/melody.js';

const RANGE = { low: 62, high: 84 };

function melodyFor(style, seed, mode = 'minor', bars = 8) {
  const key = createKey('A', mode);
  const romans =
    mode === 'minor' ? ['i', 'VI', 'iv', 'V', 'i', 'VI', 'V7', 'i'] : ['I', 'vi', 'IV', 'V', 'I', 'IV', 'V7', 'I'];
  const timeline = chordTimeline(key, [...romans, ...romans], { beatsPerChord: 4 });
  const notes = generateMelody(createRandom(seed), { key, timeline, startBeat: 0, bars, style, range: RANGE });
  return { key, timeline, notes };
}

test('a phrase plan is a period: question at the middle, answer at the end', () => {
  assert.deepEqual(phrasePlan(8), ['A', 'B', 'A*', 'HALF', 'A', 'B', 'C', 'END']);
  assert.equal(phrasePlan(16).length, 16);
  assert.equal(phrasePlan(16).at(-1), 'END');
});

for (const style of Object.keys(RHYTHM_STYLES)) {
  test(`${style} melodies stay in range and fit the harmony`, () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { key, timeline, notes } = melodyFor(style, seed);
      assert.ok(notes.length >= 8, `seed ${seed}: only ${notes.length} notes`);
      let strongNotes = 0;
      let strongChordTones = 0;
      for (const note of notes) {
        assert.ok(note.midi >= RANGE.low - 1 && note.midi <= RANGE.high + 1, `seed ${seed}: ${note.midi} out of range`);
        const chord = chordAt(timeline, note.beat);
        // Every note belongs to the key, or is a tone of the chord under it (the raised leading tone over V).
        assert.ok(
          isInKey(key, note.midi) || chordContains(chord, note.midi),
          `seed ${seed}: ${note.midi} fits neither key nor chord`
        );
        if (Number.isInteger(note.beat) && note.beat % 2 === 0) {
          strongNotes++;
          strongChordTones += chordContains(chord, note.midi) ? 1 : 0;
        }
      }
      assert.ok(
        strongChordTones / strongNotes >= 0.85,
        `seed ${seed}: only ${strongChordTones}/${strongNotes} strong beats on chord tones`
      );
    }
  });
}

test('melodies end on the tonic and move mostly by step', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { notes } = melodyFor('classical', seed, 'major');
    assert.equal(notes.at(-1).midi % 12, 9, `seed ${seed} ends on ${notes.at(-1).midi}`);
    const intervals = notes.slice(1).map((note, index) => Math.abs(note.midi - notes[index].midi));
    const steps = intervals.filter(interval => interval <= 4).length;
    assert.ok(steps / intervals.length >= 0.7, `seed ${seed}: only ${steps}/${intervals.length} small intervals`);
    assert.ok(Math.max(...intervals) <= 12, `seed ${seed}: leap of ${Math.max(...intervals)}`);
  }
});

test('motifs repeat: bar 5 brings back the opening rhythm', () => {
  const { notes } = melodyFor('trance', 3);
  const rhythmOf = bar =>
    notes.filter(note => note.beat >= bar * 4 && note.beat < bar * 4 + 4).map(note => note.beat - bar * 4);
  assert.deepEqual(rhythmOf(4), rhythmOf(0));
});

test('functional progressions end with the requested cadence', () => {
  const random = createRandom(9);
  for (let attempt = 0; attempt < 20; attempt++) {
    assert.deepEqual(functionalProgression(random, { length: 8, mode: 'major', cadence: 'authentic' }).slice(-2), [
      'V7',
      'I'
    ]);
    assert.equal(functionalProgression(random, { length: 4, mode: 'minor', cadence: 'half' }).at(-1), 'V');
  }
});
