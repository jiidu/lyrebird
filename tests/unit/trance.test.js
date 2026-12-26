import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';

const KICKS = ['kick', 'softKick'];
const BASSES = ['rollingBass', 'drivingBass', 'metalBass'];
const ARPS = ['arp', 'pluckArp'];
const LEADS = ['sawLead', 'squareLead', 'hooverLead'];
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

test('the drums, the bass and the arpeggio rest in the breakdown, and the climax has them all with the lead', () => {
  for (const song of songs) {
    for (const channels of [KICKS, BASSES, ARPS]) {
      const parts = eventsByPart(song, channels);
      assert.equal(parts.breakdown, undefined);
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
    assert.ok(song.events.filter(({ channel }) => LEADS.includes(channel)).every(({ midi }) => midi <= 66));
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

test('the saw lead opens its filter in the climax and hands the melody over to an arpeggio on the same tune', () => {
  const withSaw = songs.filter(song => song.events.some(({ channel }) => channel === 'sawLead'));
  assert.ok(withSaw.length > 0);
  for (const song of withSaw) {
    const climax = song.markers.find(({ name }) => name === 'climax').beat;
    const lead = song.events.filter(({ channel, beat }) => channel === 'sawLead' && beat >= climax);
    const arpeggio = song.events.filter(({ channel }) => channel === 'sawArp');
    const start = Math.min(...arpeggio.map(({ beat }) => beat));
    assert.ok(lead.every(({ beat }) => beat < start));
    assert.ok(arpeggio.length > 4 * lead.length);
    const tune = new Set(lead.map(({ midi }) => midi));
    assert.ok(arpeggio.some(({ midi }) => tune.has(midi)));
    assert.ok(arpeggio.every(({ midi }) => midi <= 70));
    const sweeps = song.automation.filter(
      ({ channel, param, beat }) => channel === 'sawLead' && param === 'cutoff' && beat >= climax
    );
    assert.ok(sweeps.length >= 2);
  }
});

for (const genre of ['trance', 'psytrance']) {
  test(`new songs of ${genre} differ in where the breakdown comes and in their melody`, () => {
    const breakdowns = new Set();
    const melodies = new Set();
    for (let seed = 1; seed <= 100; seed++) {
      const { events, markers } = generateSong(genre, { seed, form: 'short' });
      const start = markers.find(({ name }) => name === 'breakdown').beat;
      const tune = events.filter(({ channel }) => channel === 'pluck');
      breakdowns.add(start);
      melodies.add(tune.map(({ midi, beat }) => `${midi - tune[0].midi}@${beat - start}`).join());
    }
    assert.equal(breakdowns.size, 5);
    assert.ok(melodies.size > 50, `${melodies.size} melodies`);
  });
}

test('the filter of the square and hoover leads keeps swelling through the climax', () => {
  const withSwells = songs.filter(({ events }) =>
    events.some(({ channel }) => ['squareLead', 'hooverLead'].includes(channel))
  );
  assert.ok(withSwells.length > 0);
  for (const song of withSwells) {
    const lead = song.events.find(({ channel }) => LEADS.includes(channel)).channel;
    const index = song.markers.findIndex(({ name }) => name === 'climax');
    const start = song.markers[index].beat;
    const end = song.markers[index + 1]?.beat ?? song.lengthBeats;
    const sweeps = song.automation.filter(
      ({ channel, param, beat, rampBeats }) =>
        channel === lead && param === 'cutoff' && rampBeats > 0 && beat >= start && beat < end
    );
    assert.equal(sweeps.length, (end - start) / 8);
  }
});

test('songs with another lead have no saw arpeggio', () => {
  for (const song of songs.filter(({ events }) => !events.some(({ channel }) => channel === 'sawLead'))) {
    assert.ok(!song.events.some(({ channel }) => channel === 'sawArp'));
  }
});
