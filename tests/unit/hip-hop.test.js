import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { generateSong } from '../../src/genres/index.js';

const BASSES = ['roundBass', 'deepBass'];
const LOOPS = ['keysLoop', 'pianoLoop', 'vibesLoop'];
const LAYERS = ['strings', 'choir', 'pad'];
const LEADS = ['keysLead', 'vibesLead', 'whineLead'];
/** The looseness of the players and the swing move a note by less than this many beats. */
const LOOSENESS = 0.03;
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2, 3].map(round => generateSong('hipHop', { seed, round, form: 'short' })),
  generateSong('hipHop', { seed })
]);

const sectionsOf = song =>
  song.markers.map(({ name, beat }, index) => ({
    name,
    start: beat,
    end: song.markers[index + 1]?.beat ?? song.lengthBeats
  }));
const eventsIn = (song, channels, { start, end }) =>
  song.events.filter(
    ({ channel, beat }) => channels.includes(channel) && beat >= start - LOOSENESS && beat < end - LOOSENESS
  );

test('hip hop is slow and swings', () => {
  assert.ok(songs.every(({ bpm, swing }) => bpm >= 80 && bpm <= 100 && swing > 0));
});

test('every bar outside the breakdown has the kick on the downbeat and the snare on 2 and 4', () => {
  for (const song of songs) {
    for (const section of sectionsOf(song)) {
      const [kicks, snares] = [['kick'], ['snare']].map(channels => eventsIn(song, channels, section));
      if (section.name === 'breakdown') {
        assert.equal(kicks.length + snares.length, 0);
        continue;
      }
      const hasHitAt = (hits, beat) => hits.some(hit => Math.abs(hit.beat - beat) < LOOSENESS);
      for (let bar = section.start; bar < section.end; bar += 4) {
        assert.ok(hasHitAt(kicks, bar), `no kick at ${bar}`);
        assert.ok(hasHitAt(snares, bar + 1) && hasHitAt(snares, bar + 3), `no backbeat at ${bar}`);
      }
    }
  }
});

test('the loop runs through the whole song, and only the chorus has the hook and the held layer', () => {
  for (const song of songs) {
    for (const section of sectionsOf(song)) {
      assert.ok(eventsIn(song, LOOPS, section).length > 0, section.name);
      for (const channels of [LAYERS, LEADS]) {
        assert.equal(eventsIn(song, channels, section).length > 0, section.name === 'chorus', section.name);
      }
    }
  }
});

test('the notes of the bass do not overlap', () => {
  for (const song of songs) {
    const notes = song.events.filter(({ channel }) => BASSES.includes(channel));
    notes.slice(1).forEach(({ beat }, index) => {
      assert.ok(notes[index].beat + notes[index].duration <= beat + LOOSENESS, `beat ${beat}`);
    });
  }
});

test('every pitched part plays notes of the key', () => {
  const { tonicPc, intervals } = createKey('F', 'minor');
  const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
  const pitched = [...BASSES, ...LOOPS, ...LAYERS, ...LEADS];
  for (let round = 0; round < 6; round++) {
    const { events } = generateSong('hipHop', { seed: 6, round, key: 'F', mode: 'minor', form: 'short' });
    const outside = events.find(({ channel, midi }) => pitched.includes(channel) && !keyNotes.has(midi % 12));
    assert.equal(outside, undefined, `round ${round}`);
  }
});

test('the riff of the chorus stays the same while the chords change, and ends its halves on a held note', () => {
  const RIFF_BEATS = 16;
  for (const song of songs) {
    for (const chorus of sectionsOf(song).filter(({ name }) => name === 'chorus')) {
      const notes = eventsIn(song, LEADS, chorus);
      const riffAt = start =>
        eventsIn({ events: notes }, LEADS, { start, end: start + RIFF_BEATS }).map(({ midi }) => midi);
      for (let start = chorus.start; start < chorus.end; start += RIFF_BEATS) {
        assert.deepEqual(riffAt(start), riffAt(chorus.start));
      }
      assert.ok(notes.every(({ midi }) => midi >= 52 && midi <= 73));
      assert.ok(notes.at(-1).duration >= 2);
    }
  }
});
