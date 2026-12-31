import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { generateSong } from '../../src/genres/index.js';

const KICKS = ['kick', 'softKick'];
const BASSES = ['houseBass', 'organBass'];
const STABS = ['pianoStab', 'keysStab', 'synthStab', 'organStab'];
const LEADS = ['keysLead', 'sawLead'];
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2].map(round => generateSong('rallyHouseV2', { seed, round, form: 'short' })),
  generateSong('rallyHouseV2', { seed })
]);

/** The sections of a song with where they start and end. */
function sectionsOf(song) {
  return song.markers.map(({ name, beat }, index) => ({
    name,
    start: beat,
    end: song.markers[index + 1]?.beat ?? song.lengthBeats
  }));
}

const eventsIn = (song, channels, { start, end }) =>
  song.events.filter(({ channel, beat }) => channels.includes(channel) && beat >= start && beat < end);

test('rally house has the tempo of the genre and the sound of a PlayStation, unless another one is asked for', () => {
  assert.ok(songs.every(({ bpm }) => bpm >= 125 && bpm <= 135));
  assert.deepEqual([...new Set(songs.map(({ era }) => era))].sort(), ['ps1', 'ps2']);
  assert.equal(generateSong('rallyHouseV2', { seed: 1, era: null }).era, null);
});

test('the kick is on every beat outside the breakdown', () => {
  for (const song of songs) {
    for (const section of sectionsOf(song)) {
      const beats = eventsIn(song, KICKS, section).map(({ beat }) => beat);
      assert.equal(beats.length, section.name === 'breakdown' ? 0 : section.end - section.start);
      assert.ok(beats.every(Number.isInteger));
    }
  }
});

test('pads hold the harmony through the whole song, and every main part has stabs over them', () => {
  for (const song of songs) {
    const pads = new Map(song.events.filter(({ channel }) => channel === 'pad').map(pad => [pad.beat, pad.duration]));
    assert.equal(
      [...pads.values()].reduce((sum, duration) => sum + duration, 0),
      song.lengthBeats
    );
    for (const section of sectionsOf(song).filter(({ name }) => !['intro', 'outro'].includes(name))) {
      assert.ok(eventsIn(song, STABS, section).length > 0, section.name);
    }
  }
});

test('the stabs stay below the height where they would sound sweet', () => {
  for (const song of songs) {
    assert.ok(song.events.every(({ channel, midi }) => !STABS.includes(channel) || midi <= 74));
  }
});

test('every pitched part plays notes of the key', () => {
  const { tonicPc, intervals } = createKey('F', 'minor');
  const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
  for (let round = 0; round < 6; round++) {
    const { events } = generateSong('rallyHouseV2', { seed: 6, round, key: 'F', form: 'short' });
    const pitched = [...BASSES, ...STABS, ...LEADS, 'pad'];
    const outside = events.find(({ channel, midi }) => pitched.includes(channel) && !keyNotes.has(midi % 12));
    assert.equal(outside, undefined, `round ${round}`);
  }
});
