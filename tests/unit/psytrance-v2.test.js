import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { generateSong } from '../../src/genres/index.js';

const PITCHED = ['sawArp', 'bass', 'arp', 'bellArp', 'drone', 'pad', 'pluck', 'zap', 'bubble'];
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2].map(round => generateSong('psytranceV2', { seed, round, form: 'short' })),
  generateSong('psytranceV2', { seed })
]);

const eventsOf = (song, channel) => song.events.filter(event => event.channel === channel);

test('psytrance is as fast as real psytrance', () => {
  assert.ok(songs.every(({ bpm }) => bpm >= 138 && bpm <= 150));
});

test('the bass rolls between the kicks, stays off the beat and keeps to the roots', () => {
  for (const song of songs) {
    const bass = eventsOf(song, 'bass');
    assert.ok(bass.every(({ beat }) => !Number.isInteger(beat)));
    const perBeat = bass.length / eventsOf(song, 'kick').length;
    assert.ok(perBeat >= 0.7 && perBeat <= 3.3, `${perBeat} notes a beat`);
    assert.ok(new Set(bass.map(({ midi }) => midi)).size <= 3, 'only the roots of the chords');
  }
});

test('most basslines have two or three notes after a kick, as in real psytrance', () => {
  const beats = Array.from({ length: 80 }, (_, seed) => {
    const song = generateSong('psytranceV2', { seed, form: 'short' });
    return eventsOf(song, 'bass').length / eventsOf(song, 'kick').length;
  });
  assert.ok(beats.filter(notes => notes >= 1.8).length > beats.length * 0.6);
});

test('a whole song opens and ends without the kick', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const song = generateSong('psytranceV2', { seed });
    assert.equal(song.markers[0].name, 'opening');
    const ending = song.markers.at(-1);
    assert.equal(ending.name, 'ending');
    const kicks = eventsOf(song, 'kick').map(({ beat }) => beat);
    assert.ok(Math.min(...kicks) >= 32 && Math.max(...kicks) < ending.beat);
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
    const { events } = generateSong('psytranceV2', { seed: 6, round, key: 'F', form: 'short' });
    const outside = events.find(({ channel, midi }) => PITCHED.includes(channel) && !keyNotes.has(midi % 12));
    assert.equal(outside, undefined, `round ${round}`);
  }
});
