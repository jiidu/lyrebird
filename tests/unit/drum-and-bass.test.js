import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { generateSong } from '../../src/genres/index.js';

const SEEDS = [1, 2, 3, 6, 17];
const ROUNDS = [0, 1, 2, 3];
const MID_BASSES = ['reese', 'neuro', 'growl', 'bounce'];
const PITCHED = ['sub', ...MID_BASSES, 'keys', 'pad', 'glassLead', 'sawLead'];

const shortSongs = SEEDS.flatMap(seed =>
  ROUNDS.map(round => generateSong('drumAndBass', { seed, round, form: 'short' }))
);

/** The sections of a song with where they start and end. */
function sectionsOf(song) {
  return song.markers.map(({ name, beat }, index) => ({
    name,
    start: beat,
    end: song.markers[index + 1]?.beat ?? song.lengthBeats
  }));
}

const dropsOf = song => sectionsOf(song).filter(({ name }) => name.startsWith('drop'));
const eventsIn = (song, channel, { start, end }) =>
  song.events.filter(event => event.channel === channel && event.beat >= start && event.beat < end);
const midBassesIn = (song, section) => MID_BASSES.filter(name => eventsIn(song, name, section).length > 0);

test('drum and bass plays at 172 to 176 bpm, and its long form lasts several minutes', () => {
  assert.ok(shortSongs.every(({ bpm }) => bpm >= 172 && bpm <= 176));
  const song = generateSong('drumAndBass', { seed: 1 });
  assert.ok(song.lengthBeats / song.bpm > 3.5);
  assert.ok(song.loopStartBeat > 0);
});

test('every bar of a drop has the kick on the downbeat and the snare on 2 and 4', () => {
  for (const song of [...shortSongs, generateSong('drumAndBass', { seed: 1 })]) {
    for (const drop of dropsOf(song)) {
      const beatsOf = channel => new Set(eventsIn(song, channel, drop).map(event => event.beat));
      const [kicks, snares] = [beatsOf('kick'), beatsOf('snare')];
      for (let bar = drop.start; bar < drop.end; bar += 4) {
        assert.ok(kicks.has(bar), `${song.title}: no kick at ${bar}`);
        assert.ok(snares.has(bar + 1) && snares.has(bar + 3), `${song.title}: no backbeat at ${bar}`);
      }
    }
  }
});

test('the sub plays every note of the mid-range bass an octave lower, one note at a time', () => {
  for (const song of shortSongs) {
    for (const drop of dropsOf(song)) {
      const subs = eventsIn(song, 'sub', drop);
      const mids = MID_BASSES.flatMap(name => eventsIn(song, name, drop)).sort((one, other) => one.beat - other.beat);
      assert.deepEqual(
        mids.map(({ beat, midi }) => [beat, midi - 12]),
        subs.map(({ beat, midi }) => [beat, midi])
      );
      subs.slice(1).forEach((note, index) => {
        assert.ok(subs[index].beat + subs[index].duration <= note.beat + 0.05, 'the notes of the sub do not overlap');
      });
    }
  }
});

test('no drop has the bass sounds of the one before it, not even across rounds', () => {
  for (const seed of SEEDS) {
    const sounds = ROUNDS.flatMap(round => {
      const song = generateSong('drumAndBass', { seed, round, form: 'short' });
      return dropsOf(song).map(drop => midBassesIn(song, drop).join());
    });
    sounds.slice(1).forEach((sound, index) => assert.notEqual(sound, sounds[index]));
    assert.equal(new Set(sounds).size, 3, 'all three styles are heard');
  }
});

test('the breakdown rests from the kick and the bass and ends in a snare roll', () => {
  for (const song of shortSongs) {
    const breakdown = sectionsOf(song).find(({ name }) => name === 'breakdown');
    for (const channel of ['kick', 'sub', ...MID_BASSES]) {
      assert.equal(eventsIn(song, channel, breakdown).length, 0, channel);
    }
    assert.ok(eventsIn(song, 'pad', breakdown).length > 0);
    assert.ok(eventsIn(song, 'snare', { ...breakdown, start: breakdown.end - 4 }).length > 4);
  }
});

test('every pitched part of drum and bass plays notes of the key', () => {
  for (const mode of ['minor', 'phrygian']) {
    const { tonicPc, intervals } = createKey('F', mode);
    const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
    for (const round of ROUNDS) {
      const { events } = generateSong('drumAndBass', { seed: 6, round, key: 'F', mode, form: 'short' });
      const outside = events.find(({ channel, midi }) => PITCHED.includes(channel) && !keyNotes.has(midi % 12));
      assert.equal(outside, undefined, `${mode}, round ${round}`);
    }
  }
});
