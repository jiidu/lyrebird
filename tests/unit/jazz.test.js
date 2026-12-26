import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';

const SOLOISTS = ['vibesSolo', 'pianoSolo', 'guitarSolo', 'hornSolo'];
const COMPING = ['pianoComp', 'guitarComp', 'keysComp'];
/** The looseness of the players moves a note by less than this many beats. */
const LOOSENESS = 0.02;
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2, 3].map(round => generateSong('jazz', { seed, round, form: 'short' })),
  generateSong('jazz', { seed })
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

test('every note falls on a beat or on its swung second eighth', () => {
  for (const song of songs) {
    for (const { beat, channel } of song.events) {
      const nearest = Math.min(...[0, 2 / 3, 1].map(place => Math.abs((beat % 1) - place)));
      assert.ok(nearest < LOOSENESS, `${channel} at ${beat}`);
    }
  }
});

test('the bass walks in quarter notes, and in half notes while the drums rest in the breakdown', () => {
  for (const song of songs) {
    for (const section of sectionsOf(song)) {
      const isBreakdown = section.name === 'breakdown';
      const beats = section.end - section.start;
      assert.equal(eventsIn(song, ['bass'], section).length, isBreakdown ? beats / 2 : beats);
      assert.equal(eventsIn(song, ['ride', 'kick', 'snare', 'brushes'], section).length === 0, isBreakdown);
    }
  }
});

test('the bass stays on the strings of a double bass and never leaps more than an octave', () => {
  for (const song of songs) {
    const notes = song.events.filter(({ channel }) => channel === 'bass').map(({ midi }) => midi);
    assert.ok(notes.every(midi => midi >= 27 && midi <= 48));
    notes.slice(1).forEach((midi, index) => assert.ok(Math.abs(midi - notes[index]) <= 12));
  }
});

test('one soloist plays through the song, one note at a time, and somebody else plays the chords', () => {
  for (const song of songs) {
    const heard = channels => channels.filter(name => song.events.some(({ channel }) => channel === name));
    const [soloists, comping] = [heard(SOLOISTS), heard(COMPING)];
    assert.equal(soloists.length, 1);
    assert.equal(comping.length, 1);
    assert.notEqual(soloists[0].replace('Solo', ''), comping[0].replace('Comp', ''));
    const line = song.events.filter(({ channel }) => channel === soloists[0]);
    assert.ok(line.every(({ midi }) => midi >= 55 && midi <= 74));
    for (const section of sectionsOf(song)) {
      const notes = eventsIn(song, soloists, section);
      assert.ok(notes.length > 0, section.name);
      notes.slice(1).forEach(({ beat, midi }, index) => {
        assert.ok(notes[index].beat + notes[index].duration <= beat + 2 * LOOSENESS, `overlap at ${beat}`);
        // The theme may start again at another height, but a solo is one line.
        assert.ok(section.name !== 'solo' || Math.abs(midi - notes[index].midi) <= 10, `leap at ${beat}`);
      });
    }
  }
});
