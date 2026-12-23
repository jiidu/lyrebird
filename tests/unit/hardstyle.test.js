import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSong } from '../../src/genres/index.js';

const HARD_KICKS = ['kick', 'roundKick', 'crunchKick', 'sawKick'];
const LEADS = ['sawLead', 'wideLead'];
const SCREECHES = ['screech', 'vowelScreech'];
const songs = [1, 2, 3, 6].flatMap(seed => [
  ...[0, 1, 2].map(round => generateSong('hardstyle', { seed, round, form: 'short' })),
  generateSong('hardstyle', { seed })
]);

/** The parts of the song with the given name, as [start, end] in beats. */
function partsNamed(song, name) {
  return song.markers.flatMap((marker, index) =>
    marker.name === name ? [[marker.beat, song.markers[index + 1]?.beat ?? song.lengthBeats]] : []
  );
}

function eventsIn(song, channels, [start, end]) {
  return song.events.filter(({ channel, beat }) => channels.includes(channel) && beat >= start && beat < end);
}

test('the tempo is that of modern hardstyle', () => {
  assert.ok(songs.every(({ bpm }) => bpm >= 145 && bpm <= 160));
});

test('the kick never skips a beat, except in the breakdown, where there is none', () => {
  for (const song of songs) {
    const kicks = [...HARD_KICKS, 'shortKick'];
    for (const name of ['reverse bass', 'climax', 'raw']) {
      for (const [start, end] of partsNamed(song, name)) {
        const beats = new Set(eventsIn(song, kicks, [start, end]).map(({ beat }) => beat));
        for (let beat = start; beat < end; beat++) {
          assert.ok(beats.has(beat), `${song.title}, ${name}: no kick at ${beat}`);
        }
      }
    }
    partsNamed(song, 'breakdown').forEach(part => assert.equal(eventsIn(song, kicks, part).length, 0));
  }
});

test('the tail of a hard kick ends before the next kick, and is tuned to more than one chord', () => {
  for (const song of songs) {
    const kicks = song.events.filter(({ channel }) => HARD_KICKS.includes(channel));
    kicks
      .slice(1)
      .forEach(({ beat }, index) => assert.ok(kicks[index].beat + kicks[index].duration <= beat, `beat ${beat}`));
    assert.ok(new Set(kicks.map(({ midi }) => midi)).size > 1);
  }
});

test('the reverse bass stays between the kicks', () => {
  for (const song of songs) {
    for (const { beat, duration } of song.events.filter(({ channel }) => channel === 'reverseBass')) {
      assert.ok(beat % 1 >= 0.5 && (beat % 1) + duration <= 1);
    }
  }
});

test('the breakdown introduces the melody of the climax, and the raw part shouts it in screeches', () => {
  for (const song of songs) {
    const [breakdown] = partsNamed(song, 'breakdown');
    const [climax] = partsNamed(song, 'climax');
    const rhythmOf = (channels, part) =>
      new Set(eventsIn(song, channels, part).map(({ beat }) => (beat - part[0]) % 16));
    assert.deepEqual(rhythmOf(['keys', 'pluck'], breakdown), rhythmOf(LEADS, climax));
    for (const raw of partsNamed(song, 'raw')) {
      assert.equal(eventsIn(song, LEADS, raw).length, 0);
      assert.deepEqual(rhythmOf(SCREECHES, raw), rhythmOf(LEADS, climax));
    }
  }
});

test('chords are held under every part', () => {
  for (const song of songs) {
    for (const name of new Set(song.markers.map(marker => marker.name))) {
      for (const [start, end] of partsNamed(song, name)) {
        const chords = eventsIn(song, ['heldChords', 'pad'], [start, end]);
        const starts = new Set(chords.map(({ beat }) => beat));
        const heldBeats = [...starts].reduce(
          (sum, start) => sum + chords.find(({ beat }) => beat === start).duration,
          0
        );
        assert.equal(heldBeats, end - start, name);
      }
    }
  }
});
