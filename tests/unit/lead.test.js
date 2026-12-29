import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../../src/core/random.js';
import { HOOK_MOODS, createHook } from '../../src/compose/lead.js';
import { generateSong } from '../../src/genres/index.js';

/** A sixth: anything wider is hard to sing back. */
const WIDEST_STEP = 9;
/** A lead with only short notes breaks the melody into an arpeggio, which may leap. */
const LONGEST_ARPEGGIO_NOTE = 0.5;
const LEADS = {
  liquidDrumAndBass: ['sawLead', 'keysLead'],
  hardstyle: ['sawLead', 'wideLead'],
  rallyHouse: ['keysLead', 'sawLead']
};
/** These treat every phrase as a new start, which may begin at any height. */
const REPEATING_GENRES = ['hardstyle', 'rallyHouse'];
const PHRASE_BEATS = 16;
const phraseOf = beat => Math.floor(beat / PHRASE_BEATS);
const RANGES = {
  liquidDrumAndBass: [62, 74],
  // The melody itself keeps to 57-71; the notes of its arpeggio reach a little further.
  hardstyle: [48, 73],
  rallyHouse: [51, 67]
};

test('a hook has few notes, and its answer begins like its statement but ends differently', () => {
  for (let seed = 0; seed < 50; seed++) {
    const { bars, notes } = createHook(createRandom(seed));
    assert.equal(bars, 4);
    assert.equal(notes.length, 6);
    const [statement, answer] = [notes.slice(0, 3), notes.slice(3)].map(half => half.map(note => note.tone));
    assert.deepEqual(answer.slice(0, 2), statement.slice(0, 2));
    assert.notDeepEqual(answer.at(-1), statement.at(-1));
  }
});

test('a hook that develops begins its answer like its statement and goes on in another way', () => {
  const beatsPerHalf = 8;
  let changed = 0;
  for (let seed = 0; seed < 50; seed++) {
    const { notes } = createHook(createRandom(seed), { mood: HOOK_MOODS.anthem, isLegato: true, develops: true });
    const [statement, answer] = [0, 1].map(half =>
      notes
        .filter(({ offset }) => Math.floor(offset / beatsPerHalf) === half)
        .map(({ offset, tone }) => `${tone}@${offset % beatsPerHalf}`)
    );
    assert.deepEqual(answer.slice(0, 2), statement.slice(0, 2));
    changed += answer.slice(2, -1).join() === statement.slice(2, -1).join() ? 0 : 1;
    notes
      .slice(1)
      .forEach(({ offset }, index) => assert.ok(notes[index].offset + notes[index].duration <= offset, 'no overlap'));
  }
  assert.ok(changed > 40, `${changed} answers go on differently`);
});

test('new songs seldom share their melody, whatever its mood', () => {
  for (const [name, mood] of Object.entries(HOOK_MOODS)) {
    const melodies = Array.from({ length: 100 }, (_, seed) => {
      const { notes } = createHook(createRandom(seed), { mood });
      return notes.map(({ offset, tone }) => `${tone}@${offset}`).join();
    });
    assert.ok(new Set(melodies).size > 50, `${name}: ${new Set(melodies).size}`);
  }
});

for (const [genre, channels] of Object.entries(LEADS)) {
  test(`the leads of ${genre} move in small steps within a comfortable range`, () => {
    const [low, high] = RANGES[genre];
    let count = 0;
    for (let round = 0; round < 24; round++) {
      const { events } = generateSong(genre, { seed: 6, form: 'short', round });
      for (const channel of channels) {
        const melody = events.filter(event => event.channel === channel);
        count += melody.length;
        assert.ok(melody.every(({ midi }) => midi >= low && midi <= high));
        if (melody.every(({ duration }) => duration <= LONGEST_ARPEGGIO_NOTE)) {
          continue;
        }
        melody.slice(1).forEach(({ midi, beat }, index) => {
          const startsOver = REPEATING_GENRES.includes(genre) && phraseOf(beat) !== phraseOf(melody[index].beat);
          const step = startsOver ? 0 : Math.abs(midi - melody[index].midi);
          assert.ok(step <= WIDEST_STEP, `round ${round}, beat ${beat}: ${channel} leaps ${step} semitones`);
        });
      }
    }
    assert.ok(count > 0);
  });
}

test('the techno arpeggiator is silent while a lead plays', () => {
  for (let round = 0; round < 24; round++) {
    const { events } = generateSong('techno', { seed: 6, form: 'short', round });
    const phraseOf = event => Math.floor((event.beat + 1e-6) / 16);
    const leadPhrases = new Set(events.filter(event => event.channel === 'sawArp').map(phraseOf));
    assert.ok(
      !events.some(
        event => event.arpRate && ['stab', 'keysStab'].includes(event.channel) && leadPhrases.has(phraseOf(event))
      ),
      `round ${round}`
    );
  }
});
