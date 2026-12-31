import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';
import { TRANCE_RHYTHMS } from '../../src/learned/trance-rhythms.js';

const KICKS = ['kick', 'softKick'];
const BASSES = ['rollingBass', 'drivingBass', 'metalBass'];
const ARPS = ['arp', 'pluckArp'];
const LEADS = ['sawArp'];
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2].map(round => generateSong('tranceV2', { seed, round, form: 'short' })),
  generateSong('tranceV2', { seed })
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

/** The learned swing delays a 16th by less than this many beats. */
const SWING = 0.021;
const BEATLESS = ['opening', 'breakdown', 'ending'];

test('the tempo is one that is common in trance', () => {
  assert.ok(songs.every(({ bpm }) => bpm >= 126 && bpm <= 140));
});

test('the kick is only on beats and rarely misses one, and the bass only plays between the kicks', () => {
  /** At most three in 16 bars, and the last phrase of a section may be shorter. */
  const mostMissing = 0.08;
  for (const song of songs) {
    const kicks = song.events.filter(({ channel }) => KICKS.includes(channel));
    assert.ok(kicks.every(({ beat }) => Number.isInteger(beat)));
    const beatsWithKick = song.markers.reduce((sum, { name, beat }, index) => {
      const end = song.markers[index + 1]?.beat ?? song.lengthBeats;
      return BEATLESS.includes(name) ? sum : sum + end - beat;
    }, 0);
    assert.ok(kicks.length <= beatsWithKick && kicks.length >= beatsWithKick * (1 - mostMissing));
    const basses = song.events.filter(({ channel }) => BASSES.includes(channel));
    assert.ok(basses.length > 0 && basses.every(({ beat }) => !Number.isInteger(beat)));
  }
});

test('whole songs are built as real tracks are: long, with short breaks, and an end without the kick', () => {
  const breakShares = [];
  for (let seed = 0; seed < 20; seed++) {
    const { markers, lengthBeats } = generateSong('tranceV2', { seed });
    const bars = lengthBeats / 4;
    assert.ok(bars >= 160 && bars <= 280, `${bars} bars`);
    assert.equal(markers.at(-1).name, 'ending');
    const lengths = markers.map(({ beat }, index) => ((markers[index + 1]?.beat ?? lengthBeats) - beat) / 4);
    assert.ok(
      lengths.every(length => length % 8 === 0),
      'sections of eight bars'
    );
    const breaks = lengths.filter((_, index) => markers[index].name === 'breakdown');
    breakShares.push(breaks.reduce((sum, length) => sum + length, 0) / bars);
  }
  assert.ok(breakShares.every(share => share > 0.02 && share < 0.15));
});

test('the hats are heard as often as in real trance', () => {
  const measured = TRANCE_RHYTHMS.trance.hits.high.reduce((sum, share) => sum + share, 0);
  const seeds = Array.from({ length: 60 }, (_, seed) => seed);
  const perBar = seeds.map(seed => {
    const song = generateSong('tranceV2', { seed, form: 'short' });
    const groove = song.markers.find(({ name }) => name === 'groove').beat;
    const end = song.markers.find(({ beat }) => beat > groove).beat;
    const hats = song.events.filter(
      ({ channel, beat }) => ['openHat', 'closedHat'].includes(channel) && beat >= groove && beat < end
    );
    return hats.length / ((end - groove) / 4);
  });
  const mean = perBar.reduce((sum, count) => sum + count, 0) / perBar.length;
  assert.ok(Math.abs(mean - measured) < 1, `${mean.toFixed(1)} hats a bar, ${measured.toFixed(1)} measured`);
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

test('the music stays low and dark: most of the sequence on one note of the chord', () => {
  const chordBeats = 16;
  for (const song of songs) {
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
  for (const song of songs) {
    const climax = song.markers.find(({ name }) => name === 'climax').beat;
    const arpeggio = song.events.filter(({ channel }) => channel === 'sawArp');
    assert.ok(arpeggio.length > 0);
    assert.ok(arpeggio.every(({ midi, duration }) => midi <= 70 && duration < 0.25));
    const sweep = song.automation.find(
      ({ channel, param, beat, rampBeats }) =>
        channel === 'sawArp' && param === 'cutoff' && beat >= climax && rampBeats > 1
    );
    assert.ok(sweep);
  }
});

test('the pluck of the breakdown plays its melody in many rhythms, one note at a time and never high', () => {
  /** As many as the hooks have themselves. */
  const hookRhythms = 9;
  const rhythms = new Set();
  const seeds = Array.from({ length: 40 }, (_, seed) => seed);
  for (const seed of seeds) {
    const song = generateSong('tranceV2', { seed, form: 'short' });
    const { beat: start } = song.markers.find(({ name }) => name === 'breakdown');
    const notes = song.events.filter(({ channel }) => channel === 'pluck').sort((one, other) => one.beat - other.beat);
    assert.ok(notes.length >= 6);
    assert.ok(notes.every(({ midi }) => midi >= 41 && midi <= 72));
    notes.slice(1).forEach(({ beat }, index) => assert.ok(notes[index].beat + notes[index].duration <= beat + SWING));
    rhythms.add(notes.map(({ beat }) => beat - start).join());
  }
  assert.ok(rhythms.size > hookRhythms, `${rhythms.size} rhythms`);
});
