import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';

const KICKS = ['kick', 'softKick'];
const BASSES = ['rollingBass', 'drivingBass', 'metalBass'];
const ARPS = ['arp', 'pluckArp'];
const LEADS = ['sawArp', 'squareLead'];
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2].map(round => generateSong('trance', { seed, round, form: 'short' })),
  generateSong('trance', { seed })
]);

/** The events of some channels, by the name of the part of the song they are in. */
function eventsByPart(song, channels) {
  const parts = {};
  for (const event of song.events.filter(({ channel }) => channels.includes(channel))) {
    const { name } = song.markers.findLast(marker => marker.beat <= event.beat);
    (parts[name] ??= []).push(event);
  }
  return parts;
}

test('the tempo is that of a dark club', () => {
  assert.ok(songs.every(({ bpm }) => bpm >= 130 && bpm <= 138));
});

test('the kick is on every beat and nowhere else, and the bass only plays between the kicks', () => {
  for (const song of songs) {
    const kicks = song.events.filter(({ channel }) => KICKS.includes(channel));
    assert.ok(kicks.every(({ beat }) => Number.isInteger(beat)));
    const breakdownBeats = song.markers.reduce((sum, { name, beat }, index) => {
      const end = song.markers[index + 1]?.beat ?? song.lengthBeats;
      return name === 'breakdown' ? sum + end - beat : sum;
    }, 0);
    assert.equal(kicks.length, song.lengthBeats - breakdownBeats);
    const basses = song.events.filter(({ channel }) => BASSES.includes(channel));
    assert.ok(basses.length > 0 && basses.every(({ beat }) => !Number.isInteger(beat)));
  }
});

test('the drums and the bass rest in the breakdown, the sequence goes on, and the climax has them all with the lead', () => {
  for (const song of songs) {
    for (const channels of [KICKS, BASSES, ARPS]) {
      const parts = eventsByPart(song, channels);
      assert.equal(parts.breakdown !== undefined, channels === ARPS);
      assert.ok(parts.climax.length > 0);
    }
    assert.deepEqual(Object.keys(eventsByPart(song, LEADS)).sort(), ['breakdown', 'climax']);
  }
});

test('songs differ in their sounds', () => {
  const sounds = songs.map(song => {
    const channels = new Set(song.events.map(({ channel }) => channel));
    return [...KICKS, ...BASSES, ...ARPS, ...LEADS].filter(channel => channels.has(channel)).join();
  });
  assert.ok(new Set(sounds).size > 4);
});

test('the music stays low and dark: no lead above F#4, and most of the sequence on one note of the chord', () => {
  const chordBeats = 16;
  for (const song of songs) {
    assert.ok(song.events.filter(({ channel }) => channel === 'squareLead').every(({ midi }) => midi <= 66));
    const start = song.markers.find(({ name }) => name === 'climax').beat;
    const sequence = song.events.filter(
      ({ channel, beat }) => ARPS.includes(channel) && beat >= start && beat < start + chordBeats
    );
    const lowest = Math.min(...sequence.map(({ midi }) => midi));
    assert.ok(sequence.filter(({ midi }) => midi === lowest).length >= sequence.length / 2);
    assert.ok(
      sequence.every(({ midi }) => ![3, 4].includes(midi - lowest)),
      'no thirds'
    );
  }
});

test('the saw plays the melody only as an arpeggio, whose filter opens in the climax', () => {
  assert.ok(!songs.some(({ events }) => events.some(({ channel }) => ['sawLead', 'hooverLead'].includes(channel))));
  const withSaw = songs.filter(({ events }) => events.some(({ channel }) => channel === 'sawArp'));
  assert.ok(withSaw.length > 0);
  for (const song of withSaw) {
    const climax = song.markers.find(({ name }) => name === 'climax').beat;
    const arpeggio = song.events.filter(({ channel }) => channel === 'sawArp');
    assert.ok(arpeggio.every(({ midi, duration }) => midi <= 70 && duration < 0.25));
    const sweep = song.automation.find(
      ({ channel, param, beat, rampBeats }) =>
        channel === 'sawArp' && param === 'cutoff' && beat >= climax && rampBeats > 1
    );
    assert.ok(sweep);
  }
});

test('the filter of the square lead keeps swelling through the climax', () => {
  const withSwells = songs.filter(({ events }) => events.some(({ channel }) => channel === 'squareLead'));
  assert.ok(withSwells.length > 0);
  for (const song of withSwells) {
    const index = song.markers.findIndex(({ name }) => name === 'climax');
    const start = song.markers[index].beat;
    const end = song.markers[index + 1]?.beat ?? song.lengthBeats;
    const sweeps = song.automation.filter(
      ({ channel, param, beat, rampBeats }) =>
        channel === 'squareLead' && param === 'cutoff' && rampBeats > 0 && beat >= start && beat < end
    );
    assert.equal(sweeps.length, (end - start) / 8);
  }
});

test('the pluck of the breakdown plays its melody in many rhythms, one note at a time and never high', () => {
  /** As many as the hooks have themselves. */
  const hookRhythms = 9;
  const rhythms = new Set();
  const seeds = Array.from({ length: 40 }, (_, seed) => seed);
  for (const seed of seeds) {
    const song = generateSong('trance', { seed, form: 'short' });
    const { beat: start } = song.markers.find(({ name }) => name === 'breakdown');
    const notes = song.events.filter(({ channel }) => channel === 'pluck').sort((one, other) => one.beat - other.beat);
    assert.ok(notes.length >= 6);
    assert.ok(notes.every(({ midi }) => midi >= 41 && midi <= 72));
    notes.slice(1).forEach(({ beat }, index) => assert.ok(notes[index].beat + notes[index].duration <= beat));
    rhythms.add(notes.map(({ beat }) => beat - start).join());
  }
  assert.ok(rhythms.size > hookRhythms, `${rhythms.size} rhythms`);
});
