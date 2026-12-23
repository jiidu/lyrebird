import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { generateSong } from '../../src/genres/index.js';

const LEADS = ['squareLead', 'hooverLead', 'metalLead'];
const PITCHED = [...LEADS, 'bass', 'arp', 'bellArp', 'acid', 'drone', 'pad', 'pluck', 'zap', 'bubble'];
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2].map(round => generateSong('psytrance', { seed, round, form: 'short' })),
  generateSong('psytrance', { seed })
]);

const eventsOf = (song, channel) => song.events.filter(event => event.channel === channel);
const partOf = (song, event) => song.markers.findLast(({ beat }) => beat <= event.beat).name;

test('psytrance is faster than trance', () => {
  assert.ok(songs.every(({ bpm }) => bpm >= 138 && bpm <= 146));
});

test('the bass fills every gap between the kicks, stays off the beat and keeps to the roots', () => {
  for (const song of songs) {
    const bass = eventsOf(song, 'bass');
    const kicks = new Set(eventsOf(song, 'kick').map(({ beat }) => beat));
    assert.ok(bass.every(({ beat }) => !Number.isInteger(beat) && kicks.has(Math.floor(beat))));
    assert.deepEqual(new Set(bass.map(({ beat }) => Math.floor(beat))), kicks);
    assert.ok(new Set(bass.map(({ midi }) => midi)).size <= 3, 'only the roots of the chords');
  }
});

test('the acid line moves its filter all the time and plays in the climax but not in the breakdown', () => {
  for (const song of songs) {
    const acid = eventsOf(song, 'acid');
    assert.ok(acid.some(event => partOf(song, event) === 'climax'));
    assert.ok(acid.every(event => partOf(song, event) !== 'breakdown'));
    const cutoffs = acid.map(({ cutoffScale }) => cutoffScale);
    assert.ok(Math.max(...cutoffs) > 4 * Math.min(...cutoffs));
  }
});

test('something flies past in every song', () => {
  for (const song of songs) {
    const flying = [...eventsOf(song, 'zap'), ...eventsOf(song, 'bubble')];
    assert.ok(flying.length > 0);
  }
});

test('every pitched part stays in the Phrygian mode', () => {
  const { tonicPc, intervals } = createKey('F', 'phrygian');
  const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
  for (let round = 0; round < 6; round++) {
    const { events } = generateSong('psytrance', { seed: 6, round, key: 'F', form: 'short' });
    const outside = events.find(({ channel, midi }) => PITCHED.includes(channel) && !keyNotes.has(midi % 12));
    assert.equal(outside, undefined, `round ${round}`);
  }
});
