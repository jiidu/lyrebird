import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKey } from '../../src/core/theory.js';
import { generateSong } from '../../src/genres/index.js';

const SEEDS = [1, 2, 3, 6, 17];
const ROUNDS = [0, 1, 2, 3];
const KICKS = ['kick', 'tightKick', 'heavyKick'];
const MID_BASSES = ['warmBass', 'darkBass', 'reese'];
const PITCHED = ['sub', ...MID_BASSES, 'keys', 'pad', 'choir', 'keysLead', 'sawLead', 'darkPad', 'darkStab'];

const ROLL_DRUMS = ['snare', 'tom'];
const RISERS = ['riser', 'pulseRiser', 'reverseCymbal'];

const songsOf = genre =>
  SEEDS.flatMap(seed => ROUNDS.map(round => generateSong(genre, { seed, round, form: 'short' })));
const plainSongs = songsOf('drumAndBassV2');
const liquidSongs = songsOf('liquidDrumAndBassV2');
const shortSongs = [...plainSongs, ...liquidSongs];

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
  const song = generateSong('drumAndBassV2', { seed: 1 });
  assert.ok(song.lengthBeats / song.bpm > 3.5);
  assert.ok(song.loopStartBeat > 0);
});

test('every bar of a drop has the kick on the downbeat and the snare on 2 and 4', () => {
  for (const song of [...shortSongs, generateSong('drumAndBassV2', { seed: 1 })]) {
    for (const drop of dropsOf(song)) {
      const beatsOf = channels =>
        new Set(channels.flatMap(channel => eventsIn(song, channel, drop)).map(event => event.beat));
      const [kicks, snares] = [beatsOf(KICKS), beatsOf(['snare'])];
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

test('the drops of drum and bass change their bass every time and hold dark chords, without a melody', () => {
  const melodic = ['keys', 'keysLead', 'sawLead', 'choir'];
  for (const song of plainSongs) {
    assert.ok(!song.events.some(({ channel }) => melodic.includes(channel)));
    const [first, second] = dropsOf(song).map(drop => midBassesIn(song, drop).join());
    assert.notEqual(first, second);
    dropsOf(song).forEach(drop => assert.ok(eventsIn(song, 'darkPad', drop).length > 0));
  }
  const heard = new Set(plainSongs.flatMap(song => dropsOf(song).map(drop => midBassesIn(song, drop).join())));
  assert.deepEqual([...heard].sort(), ['darkBass', 'reese']);
});

test('the bassline of drum and bass has at most three pitches over a chord', () => {
  const chordBeats = 16;
  for (const song of plainSongs) {
    for (const drop of dropsOf(song)) {
      for (let start = drop.start; start < drop.end; start += chordBeats) {
        const pitches = eventsIn(song, 'sub', { start, end: start + chordBeats }).map(({ midi }) => midi);
        assert.ok(new Set(pitches).size <= 3);
      }
    }
  }
});

test('the breakdown rests from the kick and the bass and ends in a roll or a riser', () => {
  for (const song of shortSongs) {
    const breakdown = sectionsOf(song).find(({ name }) => name === 'breakdown');
    for (const channel of [...KICKS, 'sub', ...MID_BASSES]) {
      assert.equal(eventsIn(song, channel, breakdown).length, 0, channel);
    }
    assert.ok(eventsIn(song, 'pad', breakdown).length > 0);
    const buildUp = [...ROLL_DRUMS, ...RISERS].flatMap(channel => eventsIn(song, channel, breakdown));
    assert.ok(buildUp.length > 0);
  }
});

test('every pitched part of drum and bass plays notes of the key', () => {
  for (const mode of ['minor', 'phrygian']) {
    const { tonicPc, intervals } = createKey('F', mode);
    const keyNotes = new Set(intervals.map(interval => (tonicPc + interval) % 12));
    for (const round of ROUNDS) {
      const { events } = generateSong('drumAndBassV2', { seed: 6, round, key: 'F', mode, form: 'short' });
      const outside = events.find(({ channel, midi }) => PITCHED.includes(channel) && !keyNotes.has(midi % 12));
      assert.equal(outside, undefined, `${mode}, round ${round}`);
    }
  }
});

test('liquid drum and bass has only liquid drops with chords', () => {
  for (const song of liquidSongs) {
    const [first, second] = dropsOf(song);
    assert.deepEqual([midBassesIn(song, first), midBassesIn(song, second)], [['reese'], ['warmBass']]);
    for (const drop of [first, second]) {
      assert.ok(eventsIn(song, 'keys', drop).length > 0, 'keys');
      assert.ok(
        ['pad', 'choir'].some(channel => eventsIn(song, channel, drop).length > 0),
        'pads'
      );
    }
  }
});

test('the plain basslines leave no holes: every note lasts almost until the next one, and the filter never jumps', () => {
  const largestJump = 0.5;
  /** Full swing delays every second 16th by this many beats, and the note before it is not stretched to meet it. */
  const fullSwing = 1 / 12;
  for (const song of plainSongs) {
    for (const drop of dropsOf(song)) {
      const notes = MID_BASSES.flatMap(name => eventsIn(song, name, drop));
      notes.slice(1).forEach(({ beat, cutoffScale }, index) => {
        const previous = notes[index];
        const distance = beat - previous.beat - song.swing * fullSwing;
        assert.ok(previous.duration >= Math.min(distance, 4) * 0.85, `${song.title}: a hole before ${beat}`);
        assert.ok(Math.abs(cutoffScale - previous.cutoffScale) < largestJump);
      });
    }
  }
});
